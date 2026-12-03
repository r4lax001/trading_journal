import {expect,it} from 'vitest';
import {money,toCents,monthRange,shiftMonth} from '@/lib/client/format';
it('preserves precise financial display beyond safe integers',()=>expect(money('9007199254740993','USD')).toBe('$90,071,992,547,409.93'));
it('parses decimal amounts without binary rounding',()=>{expect(toCents('1.01')).toBe(101);expect(toCents('-0.29')).toBe(-29);expect(()=>toCents('1.001')).toThrow();});
it('handles year and leap-month boundaries',()=>{expect(shiftMonth('2026-12',1)).toBe('2027-01');expect(monthRange('2024-02').to).toBe('2024-02-29');});
