import { createContext, useContext, type ButtonHTMLAttributes } from 'react';

// Legacy builds keep their existing behavior. Native hosts may restrict each
// feature independently using their server-verified capabilities.
const DiceCapabilitiesContext = createContext({ library: true, faceImages: true });
export const DiceCapabilitiesProvider = DiceCapabilitiesContext.Provider;
export function useDiceCapabilities() { return useContext(DiceCapabilitiesContext); }
export function DiceLibraryButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { library } = useDiceCapabilities();
  return <button {...props} disabled={!library || props.disabled} />;
}
