import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Plus } from 'lucide-react';

export interface ComboboxOption {
  value: string;
  label: string;
  subtitle?: string;
}

interface SearchableComboboxProps {
  value: string;
  onChange: (val: string) => void;
  onSelect: (option: ComboboxOption) => void;
  onAddCustom?: (customValue: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  required?: boolean;
  icon?: React.ReactNode;
  customActionLabel?: string;
  noMatchHint?: string;
}

export const SearchableCombobox: React.FC<SearchableComboboxProps> = ({
  value,
  onChange,
  onSelect,
  onAddCustom,
  options,
  placeholder = 'Type to search or add...',
  required = false,
  icon,
  customActionLabel = 'Add',
  noMatchHint
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setIsFiltering(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setIsFiltering(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const query = value.trim().toLowerCase();
  const filtered = isFiltering && query
    ? options.filter(
        opt =>
          opt.label.toLowerCase().includes(query) ||
          (opt.subtitle && opt.subtitle.toLowerCase().includes(query))
      )
    : options;
  const hasExactMatch = options.some(opt => opt.label.trim().toLowerCase() === query);

  return (
    <div className="relative" ref={containerRef}>
      <div className="relative flex items-center">
        {icon && <span className="absolute left-3 text-gray-400 pointer-events-none">{icon}</span>}
        <input
          type="text"
          required={required}
          value={value}
          onFocus={() => {
            setIsFiltering(false);
            setIsOpen(true);
          }}
          onChange={e => {
            onChange(e.target.value);
            setIsFiltering(true);
            setIsOpen(true);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              if (onAddCustom && value.trim()) {
                e.preventDefault();
                onAddCustom(value.trim());
                setIsFiltering(false);
                setIsOpen(false);
              } else if (filtered.length === 1 && isOpen) {
                e.preventDefault();
                onSelect(filtered[0]);
                setIsFiltering(false);
                setIsOpen(false);
              }
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
          className={`w-full ${icon ? 'pl-8' : 'pl-3'} pr-8 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-600 bg-gray-50/50`}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setIsFiltering(false);
            setIsOpen(prev => !prev);
          }}
          className="absolute right-2.5 text-gray-400 hover:text-gray-600 p-0.5"
          aria-label="Toggle dropdown"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-xl z-40 py-1 text-xs">
          {filtered.map(opt => {
            const isSelected = Boolean(query) && opt.label.trim().toLowerCase() === query;
            return (
              <button
                key={`${opt.value}-${opt.label}`}
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => {
                  onSelect(opt);
                  setIsFiltering(false);
                  setIsOpen(false);
                }}
                className={`w-full px-3 py-2 text-left hover:bg-blue-50 hover:text-blue-700 flex items-center justify-between transition ${
                  isSelected ? 'bg-blue-50/70 text-blue-700' : ''
                }`}
              >
                <span className={`font-medium ${isSelected ? 'text-blue-700 font-semibold' : 'text-gray-800'}`}>
                  {opt.label}
                </span>
                {opt.subtitle && <span className="text-[10px] text-gray-400 ml-2">{opt.subtitle}</span>}
              </button>
            );
          })}

          {value.trim() && !hasExactMatch && (
            <button
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                if (onAddCustom) {
                  onAddCustom(value.trim());
                } else {
                  onSelect({ value: value.trim(), label: value.trim() });
                }
                setIsFiltering(false);
                setIsOpen(false);
              }}
              className="w-full px-3 py-2 text-left bg-blue-50/60 hover:bg-blue-100 text-blue-700 font-semibold flex items-center space-x-1.5 border-t border-gray-100 transition"
            >
              <Plus className="w-3.5 h-3.5 flex-shrink-0" />
              <span>
                {customActionLabel} &quot;{value.trim()}&quot;
                {noMatchHint ? ` (${noMatchHint})` : ''}
              </span>
            </button>
          )}

          {filtered.length === 0 && !value.trim() && (
            <div className="px-3 py-2.5 text-gray-400 text-center">No saved options yet. Type to add one.</div>
          )}
        </div>
      )}
    </div>
  );
};
