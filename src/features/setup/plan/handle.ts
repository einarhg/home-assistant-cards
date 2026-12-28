// What can be dragged on the plan, and how a finger, a mouse or the arrow keys move it.

import type { Point } from '../../../home/plan.ts';
import type { Settings } from '../../../home/settings.ts';
import type { Drags } from '../form.ts';

/** One thing that can be dragged. On the page it has its key as `data-handle`. */
export interface Handle {
  key: string;
  at: Point;
  /** The settings with it somewhere else. `exact`: right there, without looking for a line that it could be on. */
  moved(settings: Settings, to: Point, exact: boolean): Settings;
}

export interface Dragged {
  readonly draft: Settings;
  handles(): readonly Handle[];
  /** A movement begins. All of it is one step for Undo. */
  begin(handle: Handle): void;
  change(settings: Settings): void;
  /** While the plan is enlarged, a finger on the floor moves all of it. False when it isn't. */
  readonly enlarged: boolean;
  pan(by: Point): void;
}

/** So far a finger may slip, in pixels, before a tap becomes a movement. */
const SLIPS = 6;
/** How far an arrow key moves something, in plan units: about 6 cm, or 30 with Shift. */
const STEP = 5, FAR = 25;
const ARROWS: Readonly<Record<string, Point>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function placeOf(svg: SVGSVGElement, { clientX, clientY }: PointerEvent): Point {
  const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(svg.getScreenCTM()?.inverse());
  return [x, y];
}

interface Held {
  svg: SVGSVGElement;
  pointer: number;
  /** Where the finger went down, on the screen and on the plan. */
  x: number;
  y: number;
  start: Point;
  handle: Handle | undefined;
  /** The settings before: each step is worked out from them, so nothing adds up. */
  from: Settings;
  moved: boolean;
}

export class PlanDrags implements Drags {
  private held: Held | undefined;
  private readonly plan: Dragged;

  constructor(plan: Dragged) {
    this.plan = plan;
  }

  /** Something on the plan is being dragged. */
  get moving() { return !!this.held?.moved && !!this.held.handle; }

  private handleOf(target: EventTarget | null) {
    const key = target instanceof Element ? target.closest<SVGElement>('[data-handle]')?.dataset.handle : undefined;
    return key ? this.plan.handles().find((handle) => handle.key === key) : undefined;
  }

  down(ev: PointerEvent) {
    const svg = ev.target instanceof Element ? ev.target.closest<SVGSVGElement>('svg.plan') : null;
    if (!svg || !ev.isPrimary || ev.button) return false;
    const handle = this.handleOf(ev.target);
    if (!handle && !this.plan.enlarged) return false;
    this.held = { svg, pointer: ev.pointerId, x: ev.clientX, y: ev.clientY, start: placeOf(svg, ev), handle, from: this.plan.draft, moved: false };
    return true;
  }

  move(ev: PointerEvent) {
    const { held, plan } = this;
    if (held?.pointer !== ev.pointerId) return false;
    if (!held.moved) {
      if (Math.hypot(ev.clientX - held.x, ev.clientY - held.y) < SLIPS) return false;
      held.moved = true;
      // From here on the finger may leave the plan.
      held.svg.setPointerCapture(ev.pointerId);
      if (held.handle) plan.begin(held.handle);
    }
    const [x, y] = placeOf(held.svg, ev), by: Point = [x - held.start[0], y - held.start[1]];
    if (held.handle) plan.change(held.handle.moved(held.from, [held.handle.at[0] + by[0], held.handle.at[1] + by[1]], false));
    else plan.pan(by);
    return true;
  }

  up(ev: PointerEvent) {
    const { held } = this;
    if (held?.pointer !== ev.pointerId) return false;
    this.held = undefined;
    // What was taken away stays where it was.
    if (ev.type === 'pointercancel' && held.moved && held.handle) this.plan.change(held.from);
    return held.moved;
  }

  key(ev: KeyboardEvent) {
    const way = ARROWS[ev.key], handle = way && this.handleOf(ev.target);
    if (!handle || ev.altKey || ev.ctrlKey || ev.metaKey) return false;
    this.nudge(handle, way, ev.shiftKey ? FAR : STEP);
    return true;
  }

  /** One step in a direction, for the keys and the buttons with an arrow. */
  nudge(handle: Handle, [dx, dy]: Point, step = STEP) {
    this.plan.begin(handle);
    this.plan.change(handle.moved(this.plan.draft, [handle.at[0] + dx * step, handle.at[1] + dy * step], true));
  }
}
