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
  }],
} satisfies Fixture;
