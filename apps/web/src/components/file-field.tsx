import { useId } from "react";
import { FileButton } from "@/components/ui/file-button";

type FileFieldProps = {
  /** The button's label, such as "Choose a file". */
  label: string;
  /** A line above the button that says which file to choose. */
  hint?: string;
  /** Why the chosen file can't be used, below the button; screen readers announce it. */
  error?: string | null;
  accept: string;
  onFile: (file: File) => void;
  disabled?: boolean;
};

/**
 * A button that opens the file picker, with an optional hint above it and an
 * error below it, such as **Choose a file** on Add a source (HOST-1, HOST-2).
 */
export function FileField({ label, hint, error, accept, onFile, disabled }: FileFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid gap-2">
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      <FileButton
        className="w-full"
        accept={accept}
        onFile={onFile}
        disabled={disabled}
        aria-describedby={describedBy}
      >
        {label}
      </FileButton>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger wrap-anywhere">
          {error}
        </p>
      )}
    </div>
  );
}
