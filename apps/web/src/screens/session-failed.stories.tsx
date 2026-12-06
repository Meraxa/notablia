import { SessionFailed } from "./session-failed";

export default { title: "Screens / Session failed" };

/** The device's data couldn't be read. */
export const Default = () => <SessionFailed onBack={() => {}} />;
