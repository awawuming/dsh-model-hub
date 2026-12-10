// Development harness uses React + jsdom, not an actual DSH session.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

test('model control supports favorites, search keyboard, success history and visible failures', async () => {
  const dom = new JSDOM('<div id="root"></div>', {url:'https://dsh.test/',runScripts:'outside-only',pretendToBeVisual:true});
  const w = dom.window;
  global.window = w; global.document = w.document; global.HTMLElement = w.HTMLElement;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  w.ResizeObserver = class { observe() {} disconnect() {} };
  const React = require('react'); const ReactDOM = require('react-dom');
  const { createRoot } = require('react-dom/client'); const { act } = React;
  let api; let Control;
  w.__ModuleLoader__ = { load: bundle => { api = bundle.factory(name => name === 'react' ? React : ReactDOM); } };
  w.eval(fs.readFileSync(path.join(__dirname,'../lib/client.js'),'utf8'));
  const listeners = new Set();
  let state = { current: {provider:'a',model:'first'}, groups:[{id:'a',name:'Relay A',models:[{id:'first',name:'First'},{id:'second',name:'Second'}]},{id:'b',name:'Relay B',models:[{id:'second',name:'Second'}]}], status:'ready' };
  let fail = false; let calls = 0;
  const directory = {
    store:{subscribe: cb => {listeners.add(cb);return () => listeners.delete(cb);},getSnapshot:() => state},
    load:async()=>{},
    select:async pair => {
      calls++;
      if(fail)return {ok:false,error:{code:'session/writer-held'}};
      state={...state,current:pair}; listeners.forEach(cb=>cb()); return {ok:true};
    },
  };
  api.apply({modelDirectories:{directoryFor:()=>directory},slots:{inject:(_,generator)=>{generator().next();},register:(_,component)=>{Control=component;return {};}}});
  const root = createRoot(w.document.getElementById('root'));
  await act(async()=>root.render(React.createElement(Control,{resolver:{directoryFor:()=>directory},sessionId:'session'})));
  async function click(selector) { const el=w.document.querySelector(selector);assert.ok(el,selector);await act(async()=>el.click()); }
  async function key(el,key) {await act(async()=>el.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true})));}
  await key(w.document.querySelector('[data-mh-trigger]'), 'ArrowDown');
  assert.equal(w.document.activeElement.getAttribute('type'),'search');
  await key(w.document.activeElement,'ArrowDown');
  assert.equal(w.document.activeElement.getAttribute('data-mh-all'),'1');
  const input = w.document.querySelector('input[type=search]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(input, 'Relay B');
    input.dispatchEvent(new w.Event('input', { bubbles: true }));
  });
  assert.equal(w.document.querySelectorAll('[data-mh-model]').length, 1);
  assert.equal(w.document.querySelector('[data-mh-model]').dataset.provider, 'b');
  await act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(input, '');
    input.dispatchEvent(new w.Event('input', { bubbles: true }));
  });
  await click('[data-mh-all]');
  await click('button[aria-label="收藏 Second · Relay A"]');
  assert.equal(JSON.parse(w.localStorage.getItem('dsh-model-hub:preferences:v1')).favorites[0].provider,'a');
  await click('[data-mh-model="second"][data-provider="a"]');
  assert.equal(calls,1);
  assert.equal(JSON.parse(w.localStorage.getItem('dsh-model-hub:preferences:v1')).recent[0].model,'second');
  assert.equal(w.document.querySelector('[data-mh-menu]'),null);
  await click('[data-mh-trigger]');
  assert.ok(w.document.body.textContent.includes('收藏'));
  assert.ok(w.document.body.textContent.includes('最近使用'));
  fail=true;
  await click('[data-mh-all]');
  await click('[data-mh-model="second"][data-provider="b"]');
  assert.ok(w.document.body.textContent.includes('当前会话正忙'));
  assert.equal(JSON.parse(w.localStorage.getItem('dsh-model-hub:preferences:v1')).recent.length,1);
  await key(w.document.activeElement,'Escape');
  assert.equal(w.document.querySelector('[data-mh-menu]'),null);
  assert.equal(w.document.activeElement,w.document.querySelector('[data-mh-trigger]'));
  await act(async()=>root.unmount());
  dom.window.close(); delete global.window;delete global.document;delete global.HTMLElement;
});
