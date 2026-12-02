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

const worksheetCases = [
  ['Q1 Hindi Add', '3,456 + 2,789 का मान ज्ञात कीजिए।', '6245'],
  ['Q2 Hindi Div', '8,640 ÷ 24 को हल कीजिए।', '360'],
  ['Q3 Hindi HCF', '36 और 48 का महत्तम समापवर्तक (HCF) ज्ञात कीजिए।', '12'],
  ['Q4 Hindi LCM', '12, 18 और 30 का लघुत्तम समापवर्त्य (LCM) ज्ञात कीजिए।', '180'],
  ['Q5 Hindi Frac', '3/4 + 5/8 का मान सरलतम रूप में लिखिए।', '1.375'],
  ['Q6 Hindi Pct', '640 का 15% कितना होगा?', '96'],
  ['Q7 Hindi RatioSum', 'दो संख्याओं का अनुपात 3 : 5 है और उनका योग 64 है। दोनों संख्याएँ ज्ञात कीजिए।', '24, 40'],
  ['Q8 Hindi ProfitSP', 'एक वस्तु का क्रय मूल्य ₹800 है। उसे 15% लाभ पर बेचने पर विक्रय मूल्य कितना होगा?', '920'],
  ['Q9 Hindi Lin1', 'यदि x + 17 = 42, तो x का मान ज्ञात कीजिए।', 'x = 25'],
  ['Q10 Hindi Lin2', '3x - 7 = 20 को हल कीजिए।', 'x = 9'],
  ['Q11 Hindi Expand', '(a + 5)(a - 5) का विस्तार कीजिए।', 'a² - 25'],
  ['Q12 Hindi Sub', 'यदि 2x + 3y = 19 तथा x = 5, तो y ज्ञात कीजिए।', 'y = 3'],
  ['Q13 Hindi TriAngle', 'एक त्रिभुज के दो कोण 55° और 65° हैं। तीसरा कोण ज्ञात कीजिए।', '60°'],
  ['Q14 Hindi Square', '14 सेमी भुजा वाले वर्ग का परिमाप और क्षेत्रफल ज्ञात कीजिए।', 'Area = 196'],
  ['Q15 Hindi Rect', 'आयत की लंबाई 18 सेमी और चौड़ाई 11 सेमी है। क्षेत्रफल तथा परिमाप ज्ञात कीजिए।', 'Area = 198'],
  ['Q16 Hindi Circle', '7 सेमी त्रिज्या वाले वृत्त की परिधि ज्ञात कीजिए। (π = 22/7 लें)', '44'],
  ['Q17 Hindi QuadFac', '2x^2 - 5x - 3 का गुणनखंड कीजिए।', '(x - 3)(x + 0.5)'],
  ['Q18 Hindi QuadRoots', 'x^2 - 9 = 0 के सभी मूल ज्ञात कीजिए।', 'x₁ = 3, x₂ = -3'],
  ['Q19 Hindi RevPct', 'किसी संख्या में 20% की वृद्धि करने पर 360 प्राप्त होता है। मूल संख्या ज्ञात कीजिए।', '300'],
  ['Q20 Hindi Cylinder', 'बेलन की त्रिज्या 3.5 सेमी तथा ऊँचाई 10 सेमी है। आयतन ज्ञात कीजिए। (π = 22/7 लें)', '385']
];
let wp = 0;
for (const [lbl, q, exp] of worksheetCases) {
  getEl('scanQuestionInput').value = q;
  sandbox.solveScannedQuestion(false);
  const out = getEl('scanAnswerBox').innerHTML.replace(/<[^>]+>/g, '');
  const ok = out.includes(exp);
  if (ok) wp++;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${lbl} => ${out}`);
}
console.log(`Worksheet Tests: ${wp}/${worksheetCases.length} passed`);
if (wp !== worksheetCases.length) process.exit(1);
