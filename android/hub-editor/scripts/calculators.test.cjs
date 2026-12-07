const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');const ctx=vm.createContext({});vm.runInContext(fs.readFileSync('app/src/main/assets/assistant-tools.js','utf8')+'\nthis.C=HubAssistantTools;',ctx);const c=ctx.C;
assert.equal(c.calculate('0,1','0.2','+'),0.3);assert.equal(c.calculate('١٢','٣','÷'),4);assert.equal(c.calculate('5','0','÷'),null);assert.equal(c.calculate('5','2','−'),3);assert.equal(c.calculate('','3','+'),null);assert.equal(c.calculate('1','2','alert'),null);
assert.equal(c.percentage('120','20','inc'),144);assert.equal(c.percentage('120','20','dec'),96);assert.equal(c.percentage('120','20','part'),24);
assert.equal(c.integer('999999999999999999999999999999'),999999999999999999999999999999n);assert.equal(c.integer('-1'),null);assert.equal(c.integer('1.5'),null);
assert.equal(c.duration(['1','2','3','4']),93784n);assert.equal(c.formatDuration(93784n),'1 · 02:03:04');assert.equal(c.formatDuration(59),'00:00:59');
assert.equal(c.serverOffset('5.5'),330);assert.equal(c.serverOffset('14'),840);assert.equal(c.serverOffset('-12'),-720);assert.equal(c.serverOffset(''),null);assert.equal(c.serverOffset('15'),null);assert.equal(c.serverToLocal('2026-12-07T18:00',330),Date.UTC(2026,11,7,12,30));assert.equal(c.serverToLocal('bad',0),null);
console.log('Calculator unit tests PASS: 21 scenarios');
const scenarios=[
 ['12÷3','4'],['2+3×4','14'],['0.1+0.2','0.3'],['0.3−0.1','0.2'],
 ['200+10%','220'],['200−10%','180'],['200×10%','20'],['10%','0.1'],
 ['99999999999999999999×3','299999999999999999997'],['1÷3','0.333333333333'],['2÷3','0.666666666667'],
 ['−2×3','-6'],['2×−3','-6'],['2−−3','5'],['1÷0',null],['1+',null],['.',null],
 ['1..2',null],['alert(1)',null],['',null],['0−0','0'],['0.0000000000006','0.000000000001'],
 ['7×8+9÷3−1','58'],['5.5×2','11'],['5÷2','2.5'],['.5+.25','0.75']
];for(const [expr,value] of scenarios)assert.equal(c.evaluateExpression(expr),value,expr);
console.log('Keypad decimal expression tests PASS:',scenarios.length);
