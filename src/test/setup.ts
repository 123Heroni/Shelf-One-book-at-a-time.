import '@testing-library/jest-dom/vitest';
import {ReadableStream as NodeReadableStream} from 'node:stream/web';

if (typeof globalThis.ReadableStream === 'undefined') {
  Object.defineProperty(globalThis, 'ReadableStream', {
    value: NodeReadableStream,
    writable: true,
    configurable: true,
  });
}
