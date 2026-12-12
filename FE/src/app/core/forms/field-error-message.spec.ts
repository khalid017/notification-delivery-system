import { fieldErrorMessage } from './field-error-message';

describe('fieldErrorMessage', () => {
  it('prefers the server message, then required, email, min and max length', () => {
    expect(fieldErrorMessage(null, 'Enter it.')).toBe('');
    expect(fieldErrorMessage({ server: 'Taken.', required: true }, 'Enter it.')).toBe('Taken.');
    expect(fieldErrorMessage({ required: true, email: true }, 'Enter it.')).toBe('Enter it.');
    expect(fieldErrorMessage({ email: true }, 'Enter it.')).toBe('Enter a valid email address.');
    expect(fieldErrorMessage({ minlength: { requiredLength: 8, actualLength: 3 } }, 'x')).toBe('Use at least 8 characters.');
    expect(fieldErrorMessage({ maxlength: { requiredLength: 10000, actualLength: 10001 } }, 'x')).toBe(
      'Use at most 10,000 characters.',
    );
  });
});
