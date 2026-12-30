"""Run the shipped blueprints in an isolated Home Assistant Core process, without a network listener."""
import asyncio
import json
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

from homeassistant import bootstrap, config_entries, core, loader
from homeassistant.exceptions import HomeAssistantError
from homeassistant.setup import async_setup_component
from homeassistant.components import light
from homeassistant.components.blueprint.models import Blueprint, BlueprintInputs
from homeassistant.components.blueprint.schemas import BLUEPRINT_SCHEMA
from homeassistant.util.yaml import load_yaml_dict

ROOT = Path(__file__).resolve().parents[2] / "home-assistant"
TUB = json.loads((ROOT.parent / "test/integration/hot-tub.json").read_text("utf8"))
# The tub of most cases, and each one that is different.
TUBS = [{}, *({json.dumps(case["heater"]): case["heater"] for case in TUB["cases"] if "heater" in case}).values()]


def expand(name, **inputs):
    data = load_yaml_dict(str(ROOT / f"{name}.yaml"))
    blueprint = Blueprint(data, schema=BLUEPRINT_SCHEMA)
    instance = BlueprintInputs(blueprint, {"use_blueprint": {"input": inputs}})
    instance.validate()
    return instance.async_substitute()


class Lamp(light.LightEntity):
    """A dimmable test bulb registered with the real light component."""

    _attr_name = "Sample"
    _attr_should_poll = False
    _attr_supported_color_modes = {light.ColorMode.BRIGHTNESS}
    _attr_color_mode = light.ColorMode.BRIGHTNESS
    _attr_is_on = True
    _attr_brightness = 204

    async def async_turn_on(self, **kwargs):
        self._attr_is_on = True
        self._attr_brightness = kwargs.get("brightness", self._attr_brightness)
        self.async_write_ha_state()

    async def async_turn_off(self, **kwargs):
        self._attr_is_on = False
        self.async_write_ha_state()


def configuration():
    mode = "input_select.mode"
    return {
        "homeassistant": {"time_zone": "Atlantic/Reykjavik", "latitude": 64.1, "longitude": -21.9},
        "scene": [],
        "light": [],
        "input_select": {"mode": {"options": ["Inactive", "Film", "Intermission", "Film · Player", "Intermission · Player"]},
                         "tub": {"options": ["Unknown", "Heating up", "Ready", "In use", "Cooling down", "Standby", "Keeping warm"]}},
        "input_text": {"levels": {"max": 255}, "owner": {"max": 32}},
        "input_boolean": {name: {} for name in ["wash", "load", "other", "alarm", "rang"]},
        "input_datetime": {"wake": {"has_time": True, "has_date": False}, "tub_since": {"has_time": True, "has_date": True}},
        "script": {
            "lights": expand("film-lights", mode=mode, levels="input_text.levels", follow="Player", transition=0,
                             lamps=[{"id": "row", "lights": ["light.sample"], "film": 20, "intermission": 60}]),
            "guard": expand("settings-lock", holder="input_text.owner"),
            "start": expand("film-start"),
            "dim": {"fields": {"preset": {}}, "sequence": [{"action": "test.dim", "data": {"preset": "{{ preset }}"}}]},
        },
        "automation": [
            expand("film-follow", script="script.lights", mode=mode, player="media_player.player", tv="media_player.tv", patience=0),
            expand("appliance-waiting", state="sensor.machine", helper="input_boolean.wash", door=["binary_sensor.lid"]),
            expand("appliance-waiting-power", power="sensor.watts", helper="input_boolean.load", pause=1),
            expand("appliance-waiting-power", power="sensor.other", helper="input_boolean.other", pause=1),
            expand("wake-up", time="input_datetime.wake", helper="input_boolean.alarm",
                   also=[{"action": "input_boolean.turn_on", "target": {"entity_id": "input_boolean.rang"}}]),
            # Only the first one runs by itself.
            *({"alias": f"tub {n}", "initial_state": n == 0,
               **expand("hot-tub-record", power="sensor.tub", outside="sensor.garden", state="input_select.tub",
                        since="input_datetime.tub_since", calendar=["calendar.tub"], **{**TUB["heater"], **tub})} for n, tub in enumerate(TUBS)),
        ],
    }


async def run(hass):
    loader.async_setup(hass)
    hass.config.skip_pip = True
    config = await hass.async_add_executor_job(configuration)
    # Use the normal Core registries, integrations and services. Never start HTTP, discovery or the default devices.
    hass.config_entries = config_entries.ConfigEntries(hass, config)
    await loader.async_get_custom_components(hass)
    assert await bootstrap.async_load_base_functionality(hass)
    for domain in bootstrap.CORE_INTEGRATIONS:
        assert await async_setup_component(hass, domain, config), domain
    await bootstrap.async_process_ha_core_config(hass, config["homeassistant"])
    hass.states.async_set("sensor.watts", "0", {"unit_of_measurement": "kW"})
    hass.states.async_set("sensor.other", "0", {"unit_of_measurement": "W"})
    hass.states.async_set("sensor.tub", "40", {"unit_of_measurement": "W"})
    for domain in config.keys() - {"homeassistant", "automation", "script"}:
        assert await async_setup_component(hass, domain, config), domain
    for domain in ["script", "automation"]:
        assert await async_setup_component(hass, domain, config), domain
    await hass.data[light.DATA_COMPONENT].async_add_entities([Lamp()])
    await hass.async_start()
    await hass.async_block_till_done()
    assert len(hass.states.async_entity_ids("automation")) == 5 + len(TUBS), hass.states.async_entity_ids()
    assert "http" not in hass.config.components
    await writers(hass)
    await hot_tub(hass)
    await films(hass)
    await film_start(hass)
    await laundry(hass)
    await wake_up(hass)
    await power(hass)


async def writers(hass):
    async def claim(writer, release=False):
        answer = await hass.services.async_call("script", "guard", {"writer": writer, "release": release},
                                                blocking=True, return_response=True)
        return answer["granted"]

    one, two = "a" * 32, "b" * 32
    assert not await claim(one)  # A new helper starts as unknown, never assume a missing lock is free.
    await hass.services.async_call("input_text", "set_value", {"entity_id": "input_text.owner", "value": "ready"}, blocking=True)
    granted = await asyncio.gather(claim(one), claim(two))
    assert sorted(granted) == [False, True], granted
    owner, other = (one, two) if granted[0] else (two, one)
    assert not await claim(other, True)
    assert not await claim(other)
    assert await claim(owner, True)
    assert await claim(other)
    assert await claim(other, True)
    print("Only one writer holds the lock and only that writer can release it")


async def hot_tub(hass):
    """It says what the tub is doing, and writes each phase down once. Statistics and the calendar are stand-ins."""
    states, rows, written = hass.states, {}, []
    hass.services.async_register("recorder", "get_statistics", lambda call: {"statistics": rows},
                                 supports_response=core.SupportsResponse.ONLY)
    hass.services.async_register("calendar", "create_event", lambda call: written.append(
        [call.data["summary"], *(datetime.fromisoformat(call.data[key]).replace(tzinfo=timezone.utc).timestamp()
                                 for key in ["start_date_time", "end_date_time"])]))

    async def read(case, minutes=0):
        """Its readings, up to so many minutes ago. Gives when they began."""
        parts = [part for one in case["draws"] for part in (TUB["standby"] if one == "standby" else [one])]
        draws = [(look, mean) for length, look, mean in parts for _ in range(length // 5)]
        start = datetime.now(timezone.utc).timestamp() // 300 * 300 - 300 * len(draws) - 60 * minutes
        at = [datetime.fromtimestamp(start + 300 * i, timezone.utc).isoformat() for i in range(len(draws))]
        outside = case.get("outside", TUB["outside"])
        rows.clear()
        rows["sensor.tub"] = [{"start": t, "mean": mean, "min": TUB["looks"][look][0], "max": TUB["looks"][look][1]}
                              for t, (look, mean) in zip(at, draws) if TUB["looks"][look]]
        if outside is not None:
            rows["sensor.garden"] = [{"start": t, "mean": outside, "min": outside, "max": outside} for t in at]
        await hass.services.async_call("automation", "trigger", {"entity_id": f"automation.tub_{TUBS.index(case.get('heater', {}))}"}, blocking=True)
        await hass.async_block_till_done()
        return start

    async def begin(timestamp=0):
        await hass.services.async_call("input_datetime", "set_datetime", {
            "entity_id": "input_datetime.tub_since", "timestamp": timestamp}, blocking=True)
        written.clear()

    def since():
        return states.get("input_datetime.tub_since").attributes["timestamp"]

    for case in TUB["cases"]:
        await begin()
        start, (word, minutes) = await read(case), case["says"]
        assert states.is_state("input_select.tub", word), (case["about"], word, states.get("input_select.tub").state)
        if minutes is not None:
            assert since() == start + 60 * minutes, case["about"]

    bath = next(case for case in TUB["cases"] if case["about"] == "and out again")
    await begin()
    start = await read(bath)
    whole = [["Heating up", 180, 780], ["Ready", 780, 960], ["In use", 960, 990]]
    assert written == [[word, start + 60 * a, start + 60 * b] for word, a, b in whole], written
    await read(bath)
    assert len(written) == 3, "nothing is written twice"
    await begin(start + 60 * 960)
    await read(bath)
    assert [one[0] for one in written] == ["In use"], "nor what is older than the last entry"
    await read(bath, 60)
    assert states.is_state("input_select.tub", "Unknown"), "nothing new for an hour"

    # A bath stays in the calendar when the tub needs hours to get warm again, also when it was already on screen.
    again = next(case for case in TUB["cases"] if case["about"] == "after a bath it gets warm again")
    await begin()
    start = await read(again)
    await begin(start + 60 * 960)
    await read(again)
    assert written == [["In use", start + 60 * 960, start + 60 * 1020], ["Heating up", start + 60 * 1020, start + 60 * 1105]], written

    def reject_entry(call):
        raise HomeAssistantError("Calendar write failed")

    hass.services.async_register("calendar", "create_event", reject_entry)
    await begin()
    start = await read(bath)
    assert states.is_state("input_select.tub", "Ready") and since() == start + 60 * 990

    # While it stays warm its heat may go on and off without a run each time.
    def runs():
        return states.get("automation.tub_0").attributes["current"]

    async def turn(word):
        await hass.services.async_call("input_select", "select_option", {"entity_id": "input_select.tub", "option": word}, blocking=True)
        for watts in ["40", "2020"]:
            states.async_set("sensor.tub", watts, {"unit_of_measurement": "W"})
            await asyncio.sleep(.1)

    await turn("Ready")
    assert runs() == 0
    for word in ["Cooling down", "Unknown"]:
        await turn(word)
        assert runs() == 1, word
        await hass.services.async_call("automation", "turn_off", {"entity_id": "automation.tub_0"}, blocking=True)
        await hass.services.async_call("automation", "turn_on", {"entity_id": "automation.tub_0"}, blocking=True)
    await hass.services.async_call("automation", "turn_off", {"entity_id": "automation.tub_0"}, blocking=True)
    print("What a hot tub is doing is worked out from its power, and each phase is written down once")


async def films(hass):
    async def preset(name):
        await hass.services.async_call("script", "lights", {"preset": name}, blocking=True)

    def level():
        return hass.states.get("light.sample").attributes["brightness"]

    states = hass.states
    states.async_set("media_player.tv", "on")
    states.async_set("media_player.player", "playing")
    await hass.async_block_till_done()
    await preset("film")
    assert level() == 51 and states.get("scene.before_film")
    states.async_set("media_player.player", "paused")
    await until(lambda: level() == 153)
    states.async_set("media_player.player", "playing")
    await hass.async_block_till_done()
    assert level() == 51
    states.async_set("media_player.tv", "off")
    await hass.async_block_till_done()
    assert level() == 204 and not states.get("scene.before_film")
    await preset("film")
    await hass.services.async_call("scene", "delete", {"entity_id": "scene.before_film"}, blocking=True)
    await preset("pause")
    assert level() == 51 and states.is_state("input_select.mode", "Inactive")
    assert not states.get("scene.before_film")
    print("Player pause, resume, TV off and missing scene passed")


async def film_start(hass):
    """A TV that is off, an app that refuses while it starts up, and a player that says "playing" of the film before."""
    tv, player, asked = "media_player.big", "media_player.app", []
    ready = asyncio.Event()

    def tv_says(state, source=None):
        hass.states.async_set(tv, state, {"source": source} if source else {})

    async def turn_on(call):
        asked.append("on")
        tv_says("on", "HDMI")

    async def select(call):
        asked.append(call.data["source"])
        asyncio.get_running_loop().call_later(.7, tv_says, "on", call.data["source"])

    async def press(call):
        asked.append("search")
        hass.states.async_set(player, "idle")

    async def play(call):
        asked.append(call.data["media_content_id"])
        if not ready.is_set():
            raise ValueError("(401) unauthorized")  # as the Plex library does, which no script can go on from
        asyncio.get_running_loop().call_later(.5, lambda: hass.states.async_set(player, "playing", {"n": len(asked)}))

    async def dim(call):
        asked.append(call.data["preset"])

    for domain, name, handler in [("media_player", "turn_on", turn_on), ("media_player", "select_source", select),
                                  ("media_player", "play_media", play), ("button", "press", press), ("test", "dim", dim)]:
        hass.services.async_register(domain, name, handler)

    async def tap(film, **more):
        await hass.services.async_call("script", "turn_off", {"entity_id": "script.start"}, blocking=True)
        await hass.services.async_call("script", "turn_on", {"entity_id": "script.start", "variables": {
            "tv": tv, "player": player, "source": "App", "media_content_id": film, "media_content_type": "movie", **more}}, blocking=True)

    def over():
        return hass.states.is_state("script.start", "off")

    tv_says("off")
    hass.states.async_set(player, "playing", {"n": 0})  # still, of the film before
    asyncio.get_running_loop().call_later(5, ready.set)
    await tap("one", lights="script.dim")
    await until(over, 20)
    assert asked == ["on", "App", "one", "one", "one", "film"], asked

    asked.clear()
    tv_says("on", "HDMI")
    hass.states.async_set(player, "unavailable")
    await tap("two", search="button.look")
    await until(over, 10)
    assert asked == ["App", "search", "two"], asked

    asked.clear()
    ready.clear()
    await tap("three")
    await asyncio.sleep(1)
    await tap("four")  # another one instead
    await asyncio.sleep(1)
    tv_says("on", "HDMI")  # and then the TV is used for something else
    await until(over, 5)
    assert asked == ["three", "four"], asked
    print("film-start wakes the TV, asks an app that refuses again, takes the last tap, and leaves a TV that is used for something else")


async def laundry(hass):
    states = hass.states
    for entity, value, waiting in [
        ("sensor.machine", "unavailable", "off"), ("sensor.machine", "finished", "off"),
        ("sensor.machine", "running", "off"), ("sensor.machine", "finished", "on"),
        ("binary_sensor.lid", "off", "on"), ("binary_sensor.lid", "on", "off"),
    ]:
        states.async_set(entity, value)
        await hass.async_block_till_done()
        assert states.is_state("input_boolean.wash", waiting), (entity, value, waiting)
    print("Finished load, reconnection and door passed")


async def until(condition, seconds=5):
    async with asyncio.timeout(seconds):
        while not condition():
            await asyncio.sleep(.05)


async def wake_up(hass):
    await hass.services.async_call("input_boolean", "turn_on", {"entity_id": "input_boolean.alarm"}, blocking=True)
    alarm = datetime.now(timezone.utc) + timedelta(seconds=3)
    await hass.services.async_call("input_datetime", "set_datetime", {
        "entity_id": "input_datetime.wake", "time": alarm.strftime("%H:%M:%S"),
    }, blocking=True)
    await until(lambda: hass.states.is_state("input_boolean.rang", "on"))
    print("The alarm fired at the configured helper time")


async def power(hass):
    # Leave the actual one-minute start and idle triggers intact. Both units run side by side.
    helpers = ["input_boolean.load", "input_boolean.other"]
    await hass.services.async_call("input_boolean", "turn_on", {"entity_id": helpers}, blocking=True)
    def reading(kw, watts):
        hass.states.async_set("sensor.watts", kw, {"unit_of_measurement": "kW"})
        hass.states.async_set("sensor.other", watts, {"unit_of_measurement": "W"})

    def both(state):
        return all(hass.states.is_state(helper, state) for helper in helpers)

    start = asyncio.get_running_loop().time()
    reading("0.010", "10")
    await until(lambda: both("off"), 70)
    assert asyncio.get_running_loop().time() - start >= 59
    await asyncio.sleep(.25)
    reading("unavailable", "unavailable")
    await asyncio.sleep(.2)
    assert both("off")
    reading("0.010", "10")
    await asyncio.sleep(.2)
    start = asyncio.get_running_loop().time()
    reading("0.003", "3")
    await until(lambda: both("on"), 70)
    assert asyncio.get_running_loop().time() - start >= 59
    print("W and kW both started and ended a cycle with the configured durations")


async def main():
    with TemporaryDirectory() as folder:
        hass = core.HomeAssistant(folder)
        try:
            await run(hass)
        finally:
            await hass.async_stop(force=True)


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING)
    asyncio.run(main())
