"use client";

import { clsx as cn } from "clsx";
import { Button, FieldLabel } from "@payloadcms/ui";

const FALLBACK = "#808080";
const isHex = (value: string) => /^#[0-9a-f]{6}$/iu.test(value);

export const JsonColor = ({
  fault,
  id,
  label,
  onChange,
  readOnly,
  required,
  value,
}: {
  fault?: string;
  id: string;
  label?: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  required?: boolean;
  value: string;
}) => (
  <div className={cn("field-type text json-form__color", fault && "error")}>
    {label ? <FieldLabel label={label} path={id} required={required} /> : null}
    <div className="json-form__color-row">
      <input
        aria-label={`${label || id} swatch`}
        className="json-form__swatch"
        disabled={readOnly}
        onChange={(event) => onChange(event.target.value)}
        type="color"
        value={isHex(value) ? value : FALLBACK}
      />
      <input
        disabled={readOnly}
        id={`field-${id.replace(/\./gu, "__")}`}
        name={id}
        onChange={(event) => onChange(event.target.value)}
        placeholder="#000000"
        type="text"
        value={value}
      />
      {value && !readOnly ? (
        <Button buttonStyle="none" onClick={() => onChange("")}>
          Clear
        </Button>
      ) : null}
    </div>
    {fault ? <p className="json-form__fault">{fault}</p> : null}
  </div>
);
