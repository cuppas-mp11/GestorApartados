import React, { useState } from 'react';
import { Customer, PaymentMethod, SalePayment } from '../types';
import { formatCurrency, generateId, paymentMethodLabel, amountsMatch, getCustomerCredit, PAYMENT_METHODS } from '../utils';
import { CreditCustomerPicker } from './CreditCustomerPicker';

// Cobro de un paquete: mismas opciones que una venta (EF, TC, DEP, Saldo a favor y Pago combinado).
export const PackagePayment: React.FC<{ total: number; customers: Customer[]; saving: boolean; onConfirm: (payments: SalePayment[]) => void }> = ({ total, customers, saving, onConfirm }) => {
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [combined, setCombined] = useState(false);
  const [amounts, setAmounts] = useState<Partial<Record<PaymentMethod, string>>>({});
  const [client, setClient] = useState<Customer | null>(null);
  const [picker, setPicker] = useState(false);

  const sum = PAYMENT_METHODS.reduce((a, m) => a + (parseFloat(amounts[m.value] || '') || 0), 0);
  const usesBalance = combined ? (parseFloat(amounts.balance || '') || 0) > 0 : method === 'balance';
  const balanceAmount = combined ? parseFloat(amounts.balance || '') || 0 : total;
  const balanceOk = !usesBalance || (!!client && getCustomerCredit(client) + 0.009 >= balanceAmount);
  const ready = balanceOk && (combined ? amountsMatch(sum, total) : !!method);

  const pay = (m: PaymentMethod, amount: number): SalePayment => ({
    id: generateId(), method: m, amount,
    ...(m === 'balance' && client ? { customerId: client.id, customerName: client.name } : {}),
  });
  const confirm = () => onConfirm(
    combined
      ? PAYMENT_METHODS.filter((m) => (parseFloat(amounts[m.value] || '') || 0) > 0).map((m) => pay(m.value, parseFloat(amounts[m.value]!)))
      : [pay(method!, total)]
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mr-1">Método de pago →</span>
        {([['cash', 'EF'], ['card', 'TC'], ['transfer', 'DEP']] as [PaymentMethod, string][]).map(([m, short]) => (
          <button key={m} type="button" title={paymentMethodLabel(m)} onClick={() => { setMethod(m); setCombined(false); setPicker(false); }}
            className={`w-12 h-12 rounded-full border-2 text-[10px] font-black ${!combined && method === m ? 'border-[#2bb297] bg-[#2bb297] text-white' : 'border-slate-200 text-slate-500'}`}>{short}</button>
        ))}
        <button type="button" onClick={() => { setMethod('balance'); setCombined(false); setPicker(true); }}
          className={`px-4 py-3 rounded-xl border-2 text-[10px] font-black uppercase ${!combined && method === 'balance' ? 'border-[#c9a876] bg-[#c9a876] text-white' : 'border-[#c9a876]/50 bg-[#c9a876]/10 text-[#8a6a3f]'}`}>Saldo a favor</button>
        <button type="button" onClick={() => { setCombined(true); setMethod(null); setPicker(false); }}
          className={`px-4 py-3 rounded-xl border-2 text-[10px] font-black uppercase ${combined ? 'border-slate-700 bg-slate-700 text-white' : 'border-slate-700/30 bg-slate-700/5 text-slate-700'}`}>Pago combinado</button>
      </div>

      {combined && (
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
          {PAYMENT_METHODS.map((m) => {
            const active = amounts[m.value] !== undefined;
            return (
              <div key={m.value} className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 w-44 shrink-0 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 accent-[#2bb297]" checked={active}
                    onChange={(e) => { setAmounts((p) => { const n = { ...p }; if (e.target.checked) n[m.value] = ''; else delete n[m.value]; return n; }); if (m.value === 'balance') setPicker(e.target.checked); }} />
                  <span className="text-xs font-bold text-slate-700">{m.label}</span>
                </label>
                {active && <input type="number" min="0" step="any" aria-label={`Monto ${m.label}`} placeholder="0.00" className="w-24 min-w-0 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-bold text-right"
                  value={amounts[m.value]} onChange={(e) => setAmounts((p) => ({ ...p, [m.value]: e.target.value }))} />}
              </div>
            );
          })}
          <p className={`text-[11px] ${amountsMatch(sum, total) ? 'text-[#1a8a72]' : 'text-[#8c3a4b]'}`}>
            Suma actual: {formatCurrency(sum)} de {formatCurrency(total)}
            <span className="font-black">{amountsMatch(sum, total) ? ' ✓' : sum < total ? ` — faltan ${formatCurrency(total - sum)}` : ` — sobran ${formatCurrency(sum - total)}`}</span>
          </p>
        </div>
      )}

      {usesBalance && picker && <CreditCustomerPicker customers={customers} selectedCustomerId={client?.id || ''} onSelect={(c) => { setClient(c); setPicker(false); }} onClose={() => setPicker(false)} />}
      {usesBalance && !picker && (
        <p className="text-[10px] font-bold text-[#8a6a3f]">
          {client ? <>Saldo de <span className="font-black">{client.name}</span> ({formatCurrency(getCustomerCredit(client))}){!balanceOk && ' — no alcanza'} </> : null}
          <button type="button" className="underline" onClick={() => setPicker(true)}>{client ? 'cambiar' : 'Elegir clienta'}</button>
        </p>
      )}

      <button type="button" disabled={!ready || saving} onClick={confirm} className="w-full py-3 bg-[#2bb297] disabled:bg-slate-300 text-white text-sm font-black rounded-xl uppercase tracking-wide">
        {saving ? 'Guardando...' : `Cobrar ${formatCurrency(total)} y entregar`}
      </button>
    </div>
  );
};
