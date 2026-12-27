import { MainButton } from "./main-button";

export default { title: "Components / Main button" };

export const WithKey = () => <MainButton shortcut="Space">Show answer</MainButton>;

export const WithoutKey = () => <MainButton>Stop</MainButton>;
