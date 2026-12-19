import { FileButton } from "./file-button";

export default { title: "UI / File button" };

export const Default = () => (
  <FileButton accept="application/json,.json" onFile={() => {}}>
    Choose a file
  </FileButton>
);

export const Disabled = () => (
  <FileButton accept="application/json,.json" onFile={() => {}} disabled>
    Choose a file
  </FileButton>
);
