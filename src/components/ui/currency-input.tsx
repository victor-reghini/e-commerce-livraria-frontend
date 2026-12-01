import * as React from 'react';
import { Input, type InputProps } from './input';
import { formatCurrencyBRL } from '@/lib/utils/formatters';

export interface CurrencyInputProps
  extends Omit<InputProps, 'value' | 'onChange' | 'type'> {
  value: number;
  onValueChange: (value: number) => void;
}

export const CurrencyInput = React.forwardRef<HTMLInputElement, CurrencyInputProps>(
  ({ value, onValueChange, placeholder = 'R$ 0,00', onFocus, ...props }, ref) => {
    const safeValue = Number.isFinite(value) && value >= 0 ? value : 0;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
      const parsed = digits ? Math.round(parseInt(digits, 10)) / 100 : 0;
      onValueChange(parsed);
    };

    return (
      <Input
        ref={ref}
        type="text"
        inputMode="numeric"
        placeholder={placeholder}
        value={formatCurrencyBRL(safeValue)}
        onChange={handleChange}
        onFocus={onFocus}
        {...props}
      />
    );
  }
);
CurrencyInput.displayName = 'CurrencyInput';
