import assert from 'node:assert/strict'
import {series,compareRange} from '../frontend/src/business/trend.js'
const month=['2026-12-01','2026-12-31']
const prior=compareRange('Month',month)
assert.deepEqual(prior,['2026-11-01','2026-11-30'])
const bill=(day,n,direction='sales',status='pending')=>({invoice_date:day,grand_total:n,direction,status})
const data=series([bill('2026-12-09',8850),bill('2026-12-04',8000),bill('2026-12-04',850),bill('2026-12-01',50,'sales','draft'),bill('2026-12-09',1,'purchase','cancelled'),bill('2026-11-30',12.45,'purchase')],month,prior,'2026-12-24')
assert.deepEqual(data.rows,[['sales',17700,0,17700],['purchase',0,12.45,-12.45]])
assert.deepEqual(data.points.map(p=>p.value[0]),[0,885000,1770000])
assert.equal(data.end-data.start,23)
assert.deepEqual(compareRange('Custom',['2024-03-01','2024-03-01']),['2024-02-29','2024-02-29'])
assert.equal(compareRange('Custom',['2026-12-02','2026-12-01']),null)
assert.equal(series([],month,prior,'2026-12-24').peak,0)
assert.equal(series([bill('2026-12-31',1)],month,prior,'2026-12-24').end-data.start,30)
console.log('8 trend checks passed')
