// The Lambda's bundle loads Markdown as text (sources-stack.ts).
declare module "*.md" {
  const text: string;
  export default text;
}
