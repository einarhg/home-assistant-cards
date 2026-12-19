// Only the newest request can publish. Disposal invalidates outstanding responses.
export class HistoryRequest {
  revision = 0;

  cancel() {
    this.revision++;
  }

  async load(hass, ids, duration, publish, options = {}) {
    const revision = ++this.revision;
    const end = Date.now();
    const start = end - duration;
    let r;
    try {
      r = await hass.callWS({
        type: 'history/history_during_period',
        start_time: new Date(start).toISOString(),
        end_time: new Date(end).toISOString(),
        entity_ids: ids,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
        ...options,
      });
    } catch {
      if (revision === this.revision) publish({ start, end, r: {}, err: true });
      return;
    }
    if (revision === this.revision) publish({ start, end, r: r || {} });
  }
}
