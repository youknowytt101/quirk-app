/**
 * 防抖值（m2632 useDebounce(value, delayMs = 300)）：value 停止变化 delayMs 后 debouncedValue 才跟上；
 * isDebouncing = value !== debouncedValue（还没跟上）
 */
import { useEffect, useState } from 'react';

export function useDebounce<T>(value: T, delayMs = 300) {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return { debouncedValue, isDebouncing: value !== debouncedValue };
}
