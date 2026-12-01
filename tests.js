const fs = require('fs');
const vm = require('vm');
const path = require('path');

const code = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const makeEl = (val = '') => ({
  value: val, textContent: '', innerHTML: '', innerText: '',
  classList: { add: () => {}, remove: () => {}, toggle: () => {} },
  style: {}, addEventListener: () => {}, setSelectionRange: () => {}, setAttribute: () => {}, focus: () => {},
  querySelectorAll: () => [], getBoundingClientRect: () => ({ width: 400, height: 280, left: 0 }),
  parentElement: { getBoundingClientRect: () => ({ width: 400, height: 280 }) },
  getContext: () => new Proxy({}, { get: () => () => {} }),
  appendChild: () => {}, scrollIntoView: () => {}
});
const els = new Map();
const getEl = (id) => { if (!els.has(id)) els.set(id, makeEl()); return els.get(id); };
getEl('calcInput').value = '(25 + 15) * sqrt(9) / 2';
getEl('scanQuestionInput').value = '3x - 7 = 14';
getEl('geoShape').value = 'circle';
getEl('unitCatSelect').value = 'speed'; getEl('unitInputVal').value = '72';
getEl('linA').value = '3'; getEl('linB').value = '-7'; getEl('linC').value = '14';
getEl('quadA').value = '1'; getEl('quadB').value = '-5'; getEl('quadC').value = '6';
getEl('pctVal').value = '15'; getEl('pctTotal').value = '240';
getEl('fracNum').value = '36'; getEl('fracDen').value = '48';
getEl('siP').value = '10000'; getEl('siR').value = '8'; getEl('siT').value = '3';
getEl('plCp').value = '500'; getEl('plSp').value = '625';
getEl('matA').value = '4'; getEl('matB').value = '7'; getEl('matC').value = '2'; getEl('matD').value = '6';
getEl('statsInput').value = '10, 15, 20, 20, 25, 30';
getEl('tsdFind').value = 'dist'; getEl('tsdIn1').value = '60'; getEl('tsdIn2').value = '2.5';
getEl('quizTopic').value = 'linear';

const sandbox = {
  document: {
    getElementById: getEl, querySelectorAll: () => [],
    documentElement: { lang: 'en', classList: { add: () => {}, remove: () => {} } },
    createElement: () => makeEl(), body: { appendChild: () => {}, removeChild: () => {} }
  },
  window: { addEventListener: () => {}, devicePixelRatio: 1 },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  navigator: {}, requestAnimationFrame: () => {}, location: { protocol: 'https:', hostname: 'localhost' }, console
};
vm.createContext(sandbox);
vm.runInContext(code, sandbox);

let passed = 0, total = 0;
function check(label, expr, expected) {
  total++;
  try {
    const val = sandbox.formatNum(sandbox.compileExpression(expr, false).eval());
    const ok = val === String(expected);
    if (ok) passed++;
    console.log(`${ok ? 'PASS' : 'FAIL'} | ${label}: "${expr}" => ${val} (expected ${expected})`);
  } catch (e) {
    console.log(`FAIL | ${label}: "${expr}" threw ${e.message}`);
  }
}
function checkThrows(label, expr) {
  total++;
  try {
    const val = sandbox.compileExpression(expr, false).eval();
    console.log(`FAIL | ${label}: "${expr}" returned ${val} instead of throwing`);
  } catch (e) {
    passed++;
    console.log(`PASS | ${label}: "${expr}" => ${e.message}`);
  }
}

check('Modulo 10%3', '10%3', '1');
check('Percent 50%', '50%', '0.5');
check('Negative Power -2^-2', '-2^-2', '-0.25');
check('Uppercase SIN(30)', 'SIN(30)', '0.5');
check('Root without parens √16', '√16', '4');
check('Comma number 1,000 + 2,500', '1,000 + 2,500', '3500');
checkThrows('Asymptote tan(90)', 'tan(90)');
checkThrows('Asymptote sec(90)', 'sec(90)');
check('Trig sin 60° + cos 60°', 'sin 60° + cos 60°', '1.366025404');

console.log(`\nParser Tests: ${passed}/${total} passed`);
if (passed !== total) process.exit(1);
