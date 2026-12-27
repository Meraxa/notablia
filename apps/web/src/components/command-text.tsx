/**
 * A command in the font for code, wrapped anywhere. Its spaces show as they
 * are, because they can matter to a shell; each line is a command of its own.
 */
export function CommandText({ children }: { children: string }) {
  return (
    <p>
      <code className="font-code leading-relaxed whitespace-pre-wrap text-foreground wrap-anywhere">
        {children}
      </code>
    </p>
  );
}
