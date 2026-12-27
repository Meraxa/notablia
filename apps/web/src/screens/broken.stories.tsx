import { Broken as BrokenScreen } from "./broken";

export default { title: "Screens / Broken" };

/** An error broke a screen, or the local database can't be opened (APP-10). */
export const Broken = () => <BrokenScreen onReload={() => {}} />;
