// What the source must look like (docs/architecture.md): which folder may import which, no brand or home in general
// code, and files that do one thing. structure-exceptions.json lists what breaks a rule today. An entry that is no
// longer needed fails the test too, so the list can only get shorter.
import { readFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import ts from 'typescript';

/** A folder may import the ones before it, and itself. */
const LAYERS = ['core', 'home', 'ui', 'devices', 'features', 'cards'];
/** In these, each folder stands alone: the layers after them put them together. */
const APART = ['devices', 'features', 'cards'];
const SHARED = new Set(['devices/registry.ts', 'devices/facts.ts', 'devices/strays.ts']);
/** Words of one brand, integration or model. They belong in that brand's device module. */
const BRANDS = /[Xx]iaomi|\bmiot\b|[Ss]iemens|[Bb]osch|[Hh]ome ?[Cc]onnect|[Rr]oborock|[Dd]reame|[Ee]covacs|\bHue\b|'hue'|[Pp]lex|[Ss]onos|[Mm]usic[ _][Aa]ssistant|[Vv]ersatile|[Ww]eb[Oo][Ss]|[Aa]qara|[Ss]helly|[Ii]mmich/;
/** Lines in a file, and characters in a line. */
const LONGEST = 400, WIDEST = 160;
/** The only file that knows lit-html. */
const DRAWS = 'ui/html.ts';
/** HTML in a string: nothing in it is made safe, and it is drawn anew each time. A drawing without a name in it may be one. */
const STRING = /(?<!\b(?:html|svg))[`'"]\s*<\/?[a-z][\w-]*[\s/>]/;
const DRAWINGS = /^features\/(?:floorplan\/|music\/icons\.ts$)/;
/** A command to a device, written out. How each kind is asked is in its folder of `devices/`, for every card the same. */
const PAYLOAD = /\b(?:brightness_pct|color_temp_kelvin|hs_color|hvac_mode|seek_position|volume_level|is_volume_muted)\s*:/;
const COMMAND = /\b(?:call|callService)(?:\?\.)?\(\s*(?:\.\.\.\[\s*)?['"`](?:light|switch|cover|climate|lock|media_player|scene|vacuum|water_heater|fan|humidifier)['"`]/;
/** The only place that registers a card, so a card has one folder to look in, and importing a feature adds no card. */
const CARD = /^cards\/[^/]+\/index\.ts$/;
/** Puts every card in one file, and does nothing else. */
const ENTRY = 'home-cards.ts';

export interface Source { path: string; text: string }

/** Check layer boundaries for every dependency, and cycles only for eager runtime imports. */
export function importsOf({ path, text }: Source) {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest);
  const edges: { target: string; runtime: boolean }[] = [];
  function add(specifier: ts.Expression | undefined, runtime: boolean) {
    if (!specifier || !ts.isStringLiteralLike(specifier) || !specifier.text.startsWith('.')) return;
    edges.push({ target: posix.normalize(posix.join(posix.dirname(path), specifier.text)), runtime });
  }
  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause, names = clause?.namedBindings;
      const types = names && ts.isNamedImports(names) && names.elements.length && names.elements.every((item) => item.isTypeOnly);
      add(node.moduleSpecifier, !clause?.isTypeOnly && (!!clause?.name || !types));
    } else if (ts.isExportDeclaration(node)) {
      const names = node.exportClause;
      const types = names && ts.isNamedExports(names) && names.elements.length && names.elements.every((item) => item.isTypeOnly);
      add(node.moduleSpecifier, !node.isTypeOnly && !types);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) add(node.arguments[0], false);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) add(node.argument.literal, false);
    ts.forEachChild(node, visit);
  }
  visit(file);
  return edges;
}

function cycles(graph: Map<string, string[]>) {
  const done = new Set<string>(), stack: string[] = [], found: string[] = [];
  function visit(path: string) {
    if (done.has(path)) return;
    const start = stack.indexOf(path);
    if (start >= 0) {
      found.push('runtime import cycle: ' + [...stack.slice(start), path].join(' -> '));
      return;
    }
    stack.push(path);
    for (const target of graph.get(path) ?? []) visit(target);
    stack.pop();
    done.add(path);
  }
  for (const path of graph.keys()) visit(path);
  return found;
}

/** Every broken rule, as "file: what is wrong". Paths start in src/. */
export function problems(sources: Source[]) {
  const out: string[] = [], graph = new Map<string, string[]>();
  for (const source of sources) {
    const { path, text } = source;
    const [layer = '', folder] = path.split('/');
    const edges = importsOf(source);
    graph.set(path, edges.filter(({ runtime }) => runtime).map(({ target }) => target));
    if (path === ENTRY) continue;
    if (!LAYERS.includes(layer)) out.push(`${path}: is in no layer`);
    for (const { target } of edges) {
      const [theirs = '', other] = target.split('/');
      if (LAYERS.indexOf(theirs) > LAYERS.indexOf(layer)) out.push(`${path}: ${layer} must not import ${target}`);
      else if (theirs === layer && APART.includes(layer) && other !== folder && !SHARED.has(target)) {
        out.push(`${path}: must not import its neighbour ${target}`);
      }
    }
    /** Without the comments. */
    const code = text.replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '');
    if (layer !== 'devices') {
      const brand = code.match(BRANDS)?.[0];
      if (brand) out.push(`${path}: names a brand`);
    }
    if (layer !== 'devices' && (COMMAND.test(code) || PAYLOAD.test(code))) out.push(`${path}: writes a command to a device, not from devices/`);
    if (/^import [^;]*\bdefineCard\b/m.test(text) && !CARD.test(path)) out.push(`${path}: registers a card outside src/cards/<name>/index.ts`);
    if (path !== DRAWS && /from ['"]lit-html/.test(code)) out.push(`${path}: imports lit-html, not ${DRAWS}`);
    if (/\b(?:inner|outer)HTML\b|\binsertAdjacentHTML\b/.test(code)) out.push(`${path}: writes HTML into the page, not with draw()`);
    if (STRING.test(code) && !DRAWINGS.test(path)) out.push(`${path}: has HTML in a string, not in a template`);
    const lines = text.split('\n');
    if (lines.length > LONGEST + 1) out.push(`${path}: is longer than ${LONGEST} lines`);
    lines.forEach((line, i) => { if (line.length > WIDEST) out.push(`${path}: line ${i + 1} is longer than ${WIDEST} characters`); });
  }
  return [...new Set([...out, ...cycles(graph)])];
}

/** The project's own source files. */
export function sources(): Source[] {
  return readdirSync('src', { recursive: true, encoding: 'utf8' }).map((path) => path.replaceAll('\\', '/'))
    .filter((path) => path.endsWith('.ts')).map((path) => ({ path, text: readFileSync('src/' + path, 'utf8') }));
}
