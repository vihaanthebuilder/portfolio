// Run with node tests/my-day.cjs. No network or real profile data.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(require.resolve('../assets/my-day.js'), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
const store = {};
const storage = {};
let now = new Date(2026, 11, 29, 12).getTime();
class Clock extends Date {
  static now() { return now; }
  constructor(...args) { super(...(args.length ? args : [now])); }
}
const fixtures = {
  '/api/history': { messages: [{role:'user'}, {role:'assistant'}] },
  '/api/puzzles': { puzzles: [{solved_at: now, attempts: [{ts: now}, {ts: now - 86400000}]}] },
  '/api/results?app=math': {data: {mkAttemptsV1: JSON.stringify([{date:new Clock().toLocaleDateString()}])}},
  '/api/results?app=spelling': {data: {sbStatsV1:'{}'}}
};
async function fetch(url, opts) {
  const {hostname, pathname, search} = new URL(url);
  assert.equal(hostname, 'ais-mac-studio.local');
  if (opts.method === 'POST') {
    const {app, data} = JSON.parse(opts.body);
    assert.equal(app, 'myDay');
    store.data = data;
  }
  return {ok:true, json:async () => fixtures[pathname + search] || store};
}
function load(section) {
  const events = {};
  const nodes = {};
  const element = () => ({children:[], append(...children) { this.children.push(...children); }});
  const board = {querySelector: selector => nodes[selector] ||= element()};
  const panel = {classList:{contains: () => events.chat}};
  const listen = (name, fn) => events[name] = fn;
  const document = {
    currentScript:{dataset:{section}}, createElement:element, addEventListener:listen,
    getElementById:id => id === 'scp-panel' ? panel : section === 'hub' && board
  };
  const window = {addEventListener:listen};
  window.top = window;
  vm.runInNewContext(source, {
    crypto, AbortSignal, URLSearchParams, location:{search:''}, Date:Clock, window, document, fetch,
    MutationObserver: class { constructor(cb){ events.changed = cb; } observe(){} },
    setInterval(cb, ms) { assert.equal(ms, 15000); events.beat = cb; },
    localStorage:{ getItem:k => storage[k], setItem:(k,v) => storage[k] = v }
  });
  return {events, nodes, document};
}
(async () => {
  const hub = load('hub');
  await settle();
  const activity = hub.nodes['#day-rows'].children.map(row => row.children[2].textContent);
  assert.equal(activity[1], '0 rounds today');
  assert.equal(activity[2], '1 test today');
  assert.equal(activity[3], '1 attempt today · 1 solve today');
  assert.equal(activity[6], '1 question recorded');
  assert.match(hub.nodes['#day-note'].textContent, /Tracking started today/);
  now += 15000;
  hub.events.beat();
  await settle();
  const counters = () => Object.values(JSON.parse(store.data.myDayV1).counters)[0];
  assert.equal(counters().hub, 15000);
  hub.document.hidden = true;
  hub.events.visibilitychange();
  now += 120000;
  hub.events.beat();
  await settle();
  assert.equal(counters().hub, 15000);
  const world = load('world');
  await settle();
  now += 5000;
  world.events.chat = true;
  world.events.changed();
  now += 10000;
  world.events.beat();
  await settle();
  assert.deepEqual(counters(), {hub:15000, world:5000, chat:10000});
  now = new Date(2026,11,30,0,0,4).getTime();
  world.events.beat();
  await settle();
  assert.deepEqual(counters(), {chat:4000});
  console.log('My Day tests passed');
})();
