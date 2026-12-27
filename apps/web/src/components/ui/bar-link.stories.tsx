import { BarLink } from "./bar-link";

export default { title: "UI / Bar link" };

export const Default = () => (
  <nav aria-label="On this page" className="flex gap-1">
    <BarLink href="#today" current>
      Today
    </BarLink>
    <BarLink href="#library" current={false}>
      Library
    </BarLink>
  </nav>
);
