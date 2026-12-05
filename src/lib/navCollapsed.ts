import { storedSwitch } from "./storedChoice";

// Per browser: whether the desktop left menu is shrunk to an icon strip. Phones have their own
// slide-out menu and ignore this.
export const { load: loadNavCollapsed, save: saveNavCollapsed } = storedSwitch("phamlab.navCollapsed", false);

export { subscribeStored as subscribeNavCollapsed } from "./storedChoice";
