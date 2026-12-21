import { panelLinks, panelStyles } from '../../shared/panels.ts';
import { styles } from './styles.ts';

export const PAGE = `<style>${styles}${panelStyles}</style><div class="bg"></div><div class="shade"></div>
  <div class="wrap">${panelLinks("overview")}<div id="s-alert"></div><div class="head" id="s-head"></div>
  <div class="card" id="s-actions"></div>
  <div class="cols">
  <div class="col"><div class="card" id="s-climate"></div><div class="card" id="s-rooms"></div>
  <div class="pair"><div class="card" id="s-laundry"></div><div class="card" id="s-security"></div></div>
  <div class="card" id="s-history"></div></div>
  <div class="col"><div class="card" id="s-vacuum"></div><div class="mus" id="s-music"></div><div class="card" id="s-weather"></div><div class="card" id="s-health"></div></div>
  </div></div><div class="toast"></div>`;
