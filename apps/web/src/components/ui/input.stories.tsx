import { Input } from "./input";
import { Label } from "./label";

export default { title: "UI / Input" };

export const WithLabel = () => (
  <div className="grid max-w-sm gap-1">
    <Label htmlFor="email">Email</Label>
    <Input id="email" type="email" placeholder="you@example.com" />
  </div>
);

export const Filled = () => (
  <div className="grid max-w-sm gap-1">
    <Label htmlFor="filled">Email</Label>
    <Input id="filled" type="email" defaultValue="you@gmail.com" />
  </div>
);

export const Disabled = () => (
  <div className="grid max-w-sm gap-1">
    <Label htmlFor="disabled">Email</Label>
    <Input id="disabled" type="email" defaultValue="you@gmail.com" disabled />
  </div>
);

export const Invalid = () => (
  <div className="grid max-w-sm gap-1">
    <Label htmlFor="invalid">Feed address</Label>
    <Input id="invalid" type="url" defaultValue="http://example.com" aria-invalid="true" />
  </div>
);
