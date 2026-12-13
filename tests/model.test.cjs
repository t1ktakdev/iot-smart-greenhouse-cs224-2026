const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../assets/model.js');
const valid = {tempMin:20, tempMax:28, humidityMin:50, soilMin:35, soilMax:75,
  lightMin:12000, waterCritical:15, co2Max:1500};
test('normal operating range and inclusive input limits', () => {
  assert.equal(model.thresholdError(valid), '');
  assert.equal(model.thresholdError({...valid, soilMin:0, soilMax:100}), '');
});
test('empty, crossed and non-finite ranges', () => {
  for (const patch of [{tempMin:28}, {tempMax:10}, {soilMin:80}, {soilMax:35},
    {humidityMin:101}, {co2Max:NaN}, {lightMin:60001}, {waterCritical:-1}]) {
    assert.ok(model.thresholdError({...valid,...patch}));
  }
});
test('zone, action and source filters', () => {
  const events = [{zoneId:'ZONE-01', source:'safety', action:'Стоп'},
    {zoneId:'ZONE-02', source:'manual', action:'Старт'}];
  assert.deepEqual(model.selectEvents(events,'auto','  zone-01 '),[events[0]]);
  assert.deepEqual(model.selectEvents(events,'manual','СТАРТ'),[events[1]]);
  assert.equal(model.selectEvents(events,'alert','').length,0);
});
test('partial storage never passes as a complete snapshot', () => {
  for (const x of [null, {}, {zones:[],settings:valid}, {zones:[null],settings:valid}])
    assert.equal(model.isSnapshot(x),false);
});
