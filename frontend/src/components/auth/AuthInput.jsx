import React from "react";

/**
 * AuthInput — reusable dark-theme form input with left icon.
 *
 * Props:
 *   label     {string}     Field label (uppercase rendered, programmatically associated with input via htmlFor)
 *   icon      {ReactNode}  Left icon element
 *   error     {string}     Optional error message to display below
 *   className {string}     Extra classes for the input element
 *   variant   {string}     'student' (default) | 'operator'
 *   htmlFor   {string}     Explicit ID association for the label (auto-derived from label if not provided)
 *   All standard <input> props (type, name, value, onChange, placeholder, etc.)
 */
export default function AuthInput({
  label,
  icon,
  error,
  className = "",
  variant = "student",
  htmlFor: explicitHtmlFor,
  ...inputProps
}) {
  const inputId = explicitHtmlFor || `auth-input-${Math.random().toString(36).substring(2, 9)}`;

  return (
    <div className="auth-field">
      {label && (
        <label className="auth-label" htmlFor={inputId}>
          {label}
        </label>
      )}
      <div className="auth-input-wrap">
        {icon && (
          <span className="auth-input-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <input
          id={inputId}
          {...inputProps}
          className={`auth-input${icon ? "" : " !pl-[14px]"} ${
            variant === "operator" ? "auth-input--operator" : ""}
          } ${error ? "auth-input--error" : ""} ${className}`}
        />
      </div>
      {error && <p className="auth-field-error">{error}</p>}
    </div>
  );
}