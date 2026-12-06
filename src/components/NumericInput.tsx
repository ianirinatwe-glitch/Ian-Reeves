/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";

interface NumericInputProps {
  id: string;
  label: string;
  value: number;
  onChange: (val: number) => void;
  unit: string;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  id,
  label,
  value,
  onChange,
  unit,
  min = 0,
  max = 1000000,
  step = 0.1,
  disabled = false,
}) => {
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = parseFloat(e.target.value);
    if (isNaN(val)) {
      val = 0;
    }
    onChange(val);
  };

  const increment = () => {
    if (disabled) return;
    const newVal = Math.min(max, value + step);
    onChange(parseFloat(newVal.toFixed(3)));
  };

  const decrement = () => {
    if (disabled) return;
    const newVal = Math.max(min, value - step);
    onChange(parseFloat(newVal.toFixed(3)));
  };

  return (
    <div className="flex flex-col space-y-1 mb-3" id={`container-${id}`}>
      <div className="flex justify-between items-center text-xs font-mono">
        <label htmlFor={id} className="text-text-dim font-semibold uppercase tracking-wider text-[10px]">
          {label}
        </label>
        <span className="text-accent-blue font-bold text-[10px]">{unit}</span>
      </div>
      <div className="flex items-center bg-[#0D1117] border border-border-dim rounded overflow-hidden focus-within:border-accent-blue transition-colors">
        <button
          type="button"
          tabIndex={-1}
          onClick={decrement}
          disabled={disabled || value <= min}
          className="px-3 py-1.5 text-text-dim hover:text-text-bright hover:bg-panel disabled:opacity-20 disabled:hover:bg-transparent transition-colors font-mono font-black text-sm select-none"
        >
          -
        </button>
        <input
          id={id}
          type="number"
          value={value}
          onChange={handleInputChange}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          className="w-full bg-transparent text-center text-sm font-mono text-text-bright focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none py-1"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={increment}
          disabled={disabled || value >= max}
          className="px-3 py-1.5 text-text-dim hover:text-text-bright hover:bg-panel disabled:opacity-20 disabled:hover:bg-transparent transition-colors font-mono font-black text-sm select-none"
        >
          +
        </button>
      </div>
    </div>
  );
};
