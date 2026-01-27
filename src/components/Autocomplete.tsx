import { useState, useRef, useEffect, useCallback } from "react";
import { searchAutocomplete } from "../services/algolia";
import type { Book } from "../types";
import "./Autocomplete.css";

interface AutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelect: (item: Book) => void;
  placeholder?: string;
}

export default function Autocomplete({ value, onChange, onSelect, placeholder = "Search..." }: AutocompleteProps) {
  const [items, setItems] = useState<Book[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latestRequestIdRef = useRef<number>(0);

  const runSearch = useCallback(async (query: string, requestId: number) => {
    if (!query.trim()) {
      setItems([]);
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    try {
      const results = await searchAutocomplete(query);

      // Check if this is still the latest request
      if (requestId !== latestRequestIdRef.current) return;

      setItems(results);
      setIsOpen(true);
      setActiveIndex(-1);
    } catch (error) {
      console.error("Autocomplete search error:", error);
    }
  }, []);

  const debouncedSearch = useCallback(
    (query: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        const requestId = Date.now();
        latestRequestIdRef.current = requestId; // ✅ ref에 먼저 기록
        runSearch(query, requestId);
      }, 180);
    },
    [runSearch],
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    onChange(newValue);
    debouncedSearch(newValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActiveIndex((prev) => Math.min(prev + 1, items.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActiveIndex((prev) => Math.max(prev - 1, 0));
        break;
      case "Enter":
        if (activeIndex >= 0 && items[activeIndex]) {
          e.preventDefault();
          handleSelect(items[activeIndex]);
        }
        break;
      case "Escape":
        setIsOpen(false);
        setActiveIndex(-1);
        break;
    }
  };

  const handleSelect = (item: Book) => {
    onChange(item.title || "");
    setIsOpen(false);
    setActiveIndex(-1);
    onSelect(item);
  };

  const handleBlur = () => {
    // Delay close to allow click on item
    setTimeout(() => {
      setIsOpen(false);
      setActiveIndex(-1);
    }, 150);
  };

  const handleFocus = () => {
    if (value.trim()) setIsOpen(true); // ✅ 포커스 시에도 패널 열 수 있게
  };

  return (
    <div className="autocomplete-container">
      <input
        ref={inputRef}
        type="text"
        className="autocomplete-input"
        value={value}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
        placeholder={placeholder}
      />

      {isOpen && items.length > 0 && (
        <div className="autocomplete-panel">
          {items.map((item, index) => (
            <div
              key={item.objectID || index}
              className={`autocomplete-item ${index === activeIndex ? "is-active" : ""}`}
              onMouseDown={() => handleSelect(item)}
              onMouseEnter={() => setActiveIndex(index)}
            >
              <span className="autocomplete-title">{item.title || "-"}</span>
              <span className="autocomplete-author"> - {item.author || "-"}</span>
            </div>
          ))}
        </div>
      )}

      {isOpen && items.length === 0 && value.trim() && (
        <div className="autocomplete-panel">
          <div className="autocomplete-empty">No results found</div>
        </div>
      )}
    </div>
  );
}
