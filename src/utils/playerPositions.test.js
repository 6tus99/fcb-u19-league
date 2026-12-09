import { webcrypto } from 'crypto';
import { parsePlayerLines, validatePlayerBatch, newBatchId } from './playerPositions';
const p={full_name:'Alex Banda',main_position:'Defender',detailed_position:''};
test('paste accepts pipe-separated lines and spreadsheet tabs, optional details and main-position abbreviations',()=>{
 expect(parsePlayerLines('Alex Banda | DF | Centre-back\nJohn Phiri\tFW\n\n')).toEqual([{...p,detailed_position:'Centre-back'},{full_name:'John Phiri',main_position:'Forward',detailed_position:''}]);
});
test('main position is required and detailed position is optional',()=>{
 expect(validatePlayerBatch([p])).toBe('');expect(validatePlayerBatch([{...p,main_position:''}])).toMatch(/choose/);
 expect(validatePlayerBatch([{...p,main_position:'Striker'}])).toMatch(/choose/);
});
test('duplicates are normalised and the batch is bounded',()=>{
 expect(validatePlayerBatch([p,{...p,full_name:' alex   banda '}])).toMatch(/duplicate/);
 expect(validatePlayerBatch([])).toMatch(/1 and 100/);expect(validatePlayerBatch(Array(101).fill(p))).toMatch(/1 and 100/);
});
test('invalid names and excessively long optional details are rejected',()=>{
 expect(validatePlayerBatch([{...p,full_name:'A'}])).toMatch(/2–150/);expect(validatePlayerBatch([{...p,detailed_position:'a'.repeat(101)}])).toMatch(/100 characters/);
});
test('batch references are fresh valid UUIDs',()=>{
 const a=newBatchId(),b=newBatchId();expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);expect(a).not.toBe(b);
});

beforeAll(() => { Object.defineProperty(window, 'crypto', { configurable: true, value: webcrypto }); });
