
import { useState, useRef, useEffect } from 'react';
import { TOKENS, TOKEN_LIST } from '../utils/tokens';
import './TokenSelector.css';

interface TokenSelectorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

function TokenSelector({ value, onChange, disabled = false }: TokenSelectorProps): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const selectedToken = TOKENS[value];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (symbol: string) => {
    onChange(symbol);
    setIsOpen(false);
  };

  return (
    <div className="token-selector" ref={dropdownRef}>
      <button
        type="button"
        className={`token-select-button ${disabled ? 'disabled' : ''}`}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
      >
        <div className="token-select-content">
          <img src={selectedToken.logo} alt={selectedToken.symbol} className="token-logo-img" />
          <span className="token-symbol">{selectedToken.symbol}</span>
        </div>
        <svg className="dropdown-arrow" width="12" height="8" viewBox="0 0 12 8" fill="none">
          <path d="M1 1.5L6 6.5L11 1.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {isOpen && (
        <div className="token-dropdown">
          {TOKEN_LIST.map((token) => (
            <button
              key={token.symbol}
              type="button"
              className={`token-option ${value === token.symbol ? 'selected' : ''}`}
              onClick={() => handleSelect(token.symbol)}
            >
              <img src={token.logo} alt={token.symbol} className="token-logo-img" />
              <span className="token-symbol">{token.symbol}</span>
              {value === token.symbol && (
                <svg className="check-icon" width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M13.5 4L6 11.5L2.5 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default TokenSelector;