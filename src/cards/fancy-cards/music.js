// fancy-music-card: now playing on the living room speaker, with cover art, player buttons,
// volume, and "Choose music" (the music library).

import { openMoreInfo, stateObj } from '../../shared/ha.js';
import { SPEAKER } from '../../shared/house.js';
import { ICONS, eqBars, musicCss, openLibrary, readPlayer, setVolume, toggleMute } from '../../shared/music.js';
import { esc } from '../../shared/text.js';
import { FancyCard } from './base.js';

class MusicCard extends FancyCard {
  static defaults = { name: 'Living room music', player: SPEAKER };

  getGridOptions() {
    return { columns: 12, rows: 4, min_rows: 3 };
  }

  getCardSize() {
    return 4;
  }

  set hass(hass) {
    super.hass = hass;
    if (this.library) this.library.setHass(hass);
  }

  get hass() {
    return this._hass;
  }

  disconnectedCallback() {
    if (this.library) this.library.close();
  }

  signature(hass) {
    const s = stateObj(hass, this.config.player);
    if (!s) return 'x';
    const a = s.attributes || {};
    return [s.state, a.media_title, a.media_artist, a.entity_picture, a.volume_level, a.is_volume_muted, a.shuffle].join('|');
  }

  onAction(d) {
    const id = this.config.player;
    const call = (domain, service, data) => this.call(domain, service, data);
    if (d.act === 'pp') this.call('media_player', 'media_play_pause', { entity_id: id });
    else if (d.act === 'prev') this.call('media_player', 'media_previous_track', { entity_id: id });
    else if (d.act === 'next') this.call('media_player', 'media_next_track', { entity_id: id });
    else if (d.act === 'mute') toggleMute(call, this._hass, id);
    else if (d.act === 'lib') {
      if (!this.library) this.library = openLibrary(this, this._hass, id, () => (this.library = null));
    } else if (d.act === 'info') openMoreInfo(this, id);
  }

  render() {
    const c = this.config;
    const p = readPlayer(this._hass, c.player);
    this.shadowRoot.innerHTML = `<style>
          :host{display:block}*{box-sizing:border-box}ha-icon{--mdc-icon-size:22px}
          ${musicCss.eqKeyframes}
          .card{position:relative;overflow:hidden;border-radius:var(--ha-card-border-radius,16px);color:#fff;background:#141a2e;min-height:100%;font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
          .bg{position:absolute;inset:-30px;background:linear-gradient(135deg,#4338ca,#0ea5e9) center/cover;filter:blur(28px) saturate(1.3);opacity:.55;transform:scale(1.1)}
          .sh{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,14,30,.35),rgba(10,14,30,.85))}
          .in{position:relative;padding:14px 16px;display:flex;flex-direction:column;gap:12px}
          .top{display:flex;gap:14px;align-items:center}
          .art{width:76px;height:76px;flex:none;border-radius:12px;overflow:hidden;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(0,0,0,.4);cursor:pointer}
          ${musicCss.art}.art ha-icon{--mdc-icon-size:34px;opacity:.6}
          .ti{flex:1;min-width:0;cursor:pointer}
          .k{font-size:11px;letter-spacing:.8px;text-transform:uppercase;opacity:.7;display:flex;align-items:center;gap:6px}
          .eq{display:inline-flex;align-items:flex-end;gap:2px;height:11px}${musicCss.eqBars}
          .tt{font-size:17px;font-weight:700;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .sb{font-size:13px;opacity:.78;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .ctl{display:flex;align-items:center;gap:8px}
          button{font-family:inherit;border:0;cursor:pointer;color:#fff;background:none;-webkit-tap-highlight-color:transparent;transition:transform .12s}
          button:active{transform:scale(.92)}
          .rb{width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.12)}
          .pp{width:48px;height:48px;background:#fff;color:#111}.pp ha-icon{--mdc-icon-size:28px}
          .vol{flex:1;min-width:60px;display:flex;align-items:center;gap:6px}${musicCss.icons}.ctl .rb{background:none!important;box-shadow:none!important;opacity:.85}.ctl .rb.pp{background:#7dd3fc!important;color:#062033!important;opacity:1}.ctl .rb.pp .mi{width:46%;height:46%}${musicCss.muteButton}
          input[type=range]{flex:1;min-width:0;accent-color:#7dd3fc;height:28px}
          .lib{display:flex;align-items:center;gap:6px;height:40px;padding:0 14px;border-radius:999px;background:rgba(255,255,255,.92);color:#111;font-weight:700;font-size:13px;flex:none}
          .lib ha-icon{--mdc-icon-size:20px}
        </style><ha-card style="background:none;border:none;box-shadow:none;height:100%"><div class="card"><div class="bg"${p.art ? ` style="background-image:url('${esc(p.art).replace(/'/g, '%27')}')"` : ''}></div><div class="sh"></div><div class="in">
          <div class="top">
            <div class="art" data-act="lib" title="Choose music">${p.art ? `<img src="${esc(p.art)}" alt="">` : '<ha-icon icon="mdi:music"></ha-icon>'}</div>
            <div class="ti" data-act="info"><div class="k">${p.playing ? `<span class="eq">${eqBars()}</span>` : '<ha-icon icon="mdi:speaker" style="--mdc-icon-size:14px"></ha-icon>'}${esc(c.name)}</div>
              <div class="tt">${esc(p.title)}</div><div class="sb">${esc(p.subtitle)}</div></div>
            <button class="lib" data-act="lib"><ha-icon icon="mdi:music-box-multiple"></ha-icon>Choose music</button>
          </div>
          <div class="ctl">
            <button class="rb" data-act="prev" aria-label="Previous">${ICONS.prev}</button>
            <button class="rb pp" data-act="pp" aria-label="Play/pause">${p.playing ? ICONS.pause : ICONS.play}</button>
            <button class="rb" data-act="next" aria-label="Next">${ICONS.next}</button>
            <div class="vol"><button class="rb" data-act="mute" aria-label="Mute">${p.muted ? ICONS.muted : ICONS.sound}</button>
              <input type="range" min="0" max="100" step="1" value="${p.volume ?? 0}" ${p.volume == null ? 'disabled' : ''} aria-label="Volume"></div>
          </div>
        </div></div></ha-card>`;
    this.bindActions();
    const slider = this.shadowRoot.querySelector('input[type=range]');
    if (slider) {
      slider.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      slider.addEventListener('change', () => setVolume((d, s, data) => this.call(d, s, data), c.player, slider.value));
    }
    this.shadowRoot.querySelectorAll('img').forEach((img) =>
      img.addEventListener('error', () => {
        if (img.parentNode) img.parentNode.removeChild(img);
      }),
    );
  }
}

export const music = ['fancy-music-card', MusicCard, { name: 'Fancy music', description: 'Now playing with music library browser' }];
