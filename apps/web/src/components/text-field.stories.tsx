import { TextField } from "./text-field";

export default { title: "Components / Text field" };

export const WithHint = () => (
  <div className="max-w-sm">
    <TextField
      label="Feed address"
      hint="The address of a learn.json file, starting with https://"
      type="url"
      placeholder="https://example.com/learn.json"
    />
  </div>
);

export const WithError = () => (
  <div className="max-w-sm">
    <TextField
      label="Feed address"
      hint="The address of a learn.json file, starting with https://"
      type="url"
      defaultValue="https://example.com/notes"
      error="notablia couldn't load this address. The server answered 404 Not Found."
    />
  </div>
);
