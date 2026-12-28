import type { Fixture } from '../fixture-types.mts';
import { house, registry, s, withChanges } from '../states.mts';

export default {
  tag: 'home-health-card',
  time: '2026-12-17T00:45:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [{
    name: 'health',
    about: 'Low batteries, a disabled automation, a device that is gone.',
    states: withChanges(house(), { 'light.demo_gone': s('unavailable', { friendly_name: 'Desk lamp' }) }),
    hass: { entities: registry },
  }, {
    name: 'battery', about: 'A single group with its remedy and household action open.', viewport: 'phone',
    states: { 'sensor.demo_battery': s('12', { friendly_name: 'Window sensor', device_class: 'battery' }) },
    hass: { user: { is_admin: true } }, prep: [{ click: '.row' }],
  }, {
    name: 'quiet', about: 'No findings, without access to automation traces.', states: {}, hass: { user: { is_admin: false } },
  }, {
    name: 'groups', about: 'A powered down appliance, an ignored battery and two active groups.', viewport: 'phone',
    home: set => { (set.home ??= {}).ignored_findings = ['sensor.demo_spare#battery']; },
    hass: { user: { is_admin: true }, entities: {
      'sensor.demo_washing_machine_power_state': { device_id: 'washer' }, 'select.demo_program': { device_id: 'washer' },
    } },
    states: {
      'sensor.demo_washing_machine_power_state': s('off'), 'select.demo_program': s('unavailable'),
      'sensor.demo_spare': s('8', { device_class: 'battery' }), 'sensor.demo_remote': s('9', { device_class: 'battery' }),
      'automation.demo_test': s('off'),
    },
  }],
} satisfies Fixture;
