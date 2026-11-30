// Styles Clerk's <SignIn>/<SignUp> to match the portal: Inter, white
// buttons with a green border, the same inputs as .field in portal.css.
//
// Everything goes through Clerk's appearance API on purpose: styles set here
// are applied by Clerk itself with the right specificity, so there's no
// !important and no CSS reaching into Clerk's internal markup (which Clerk
// warns can break when its components update).
//
// Hex values mirror the tokens in portal.css, since Clerk's styles can't
// read CSS variables reliably in every element.
import type { ComponentProps } from 'react';
import type { SignIn } from '@clerk/nextjs';

type ClerkAppearance = NonNullable<ComponentProps<typeof SignIn>['appearance']>;

const GREEN = '#1F4D32';
const GREEN_SOFT = '#EEF3F0';
const INK = '#141414';
const INK_3 = '#666666';
const RULE = '#E3E2DE';
const INPUT_BORDER = '#DAD9D5';
const DANGER = '#B42318';
const SANS = 'var(--font-inter), Inter, system-ui, sans-serif';

const label = { fontFamily: SANS, fontSize: '13px', fontWeight: 500, color: '#444444' } as const;

// The portal's one button: white, green border, green text. Pill-shaped and
// taller on the sign-in box.
const outlineButton = {
  height: '46px',
  borderRadius: '23px',
  border: `1px solid ${GREEN}`,
  background: '#ffffff',
  backgroundImage: 'none',
  boxShadow: 'none',
  color: GREEN,
  fontFamily: SANS,
  fontSize: '14px',
  fontWeight: 600,
  letterSpacing: 0,
  textTransform: 'none',
  transition: 'background-color .15s',
  '&:hover': { background: GREEN_SOFT, color: GREEN },
  '&:focus-visible': { outline: `2px solid ${GREEN}`, outlineOffset: '2px' },
} as const;

export const portalClerkAppearance = {
  variables: {
    colorPrimary: GREEN,
    colorPrimaryForeground: '#ffffff',
    colorDanger: DANGER,
    colorForeground: INK,
    colorMutedForeground: INK_3,
    colorNeutral: INK,
    colorBackground: '#ffffff',
    colorInput: '#ffffff',
    colorInputForeground: INK,
    colorBorder: RULE,
    colorRing: GREEN_SOFT,
    colorShadow: 'transparent',
    fontFamily: SANS,
    fontFamilyButtons: SANS,
    fontSize: '14px',
    borderRadius: '8px',
  },
  options: {
    logoPlacement: 'none',
    socialButtonsVariant: 'blockButton',
    socialButtonsPlacement: 'top',
  },
  elements: {
    rootBox: { width: '100%' },
    // cardBox is Clerk's outer frame (border + shadow) - the second card that
    // made it look like a card inside our card.
    cardBox: { width: '100%', maxWidth: '100%', border: 'none', boxShadow: 'none', borderRadius: 0, background: 'transparent', overflow: 'visible' },
    card: { width: '100%', padding: 0, margin: 0, gap: '18px', border: 'none', boxShadow: 'none', borderRadius: 0, background: 'transparent' },
    // Our own heading sits above the form, so Clerk's duplicate title goes.
    header: { display: 'none' },
    main: { gap: '16px' },

    socialButtonsRoot: { margin: 0 },
    socialButtons: { gap: '10px' },
    // Clerk's own social button rule is more specific than a plain element
    // style, so the size, border and shadow go in a doubled selector.
    socialButtonsBlockButton: {
      ...outlineButton,
      padding: '0 16px',
      '&&': { height: '46px', borderWidth: '1px', borderStyle: 'solid', borderColor: GREEN, boxShadow: 'none' },
    },
    socialButtonsBlockButtonText: { fontFamily: SANS, fontSize: '14px', fontWeight: 600, color: GREEN },
    socialButtonsProviderIcon: { width: '18px', height: '18px' },
    lastAuthenticationStrategyBadge: {
      background: GREEN_SOFT,
      color: GREEN,
      border: 'none',
      fontFamily: SANS,
      fontSize: '11px',
      fontWeight: 600,
      borderRadius: '10px',
    },

    // The "or" divider: no extra margin - main's gap already spaces it.
    dividerRow: { margin: '6px 0' },
    dividerLine: { background: RULE, height: '1px' },
    dividerText: { fontFamily: SANS, fontSize: '12px', color: '#999999', margin: '0 12px' },

    form: { gap: '14px' },
    formFieldRow: { margin: 0 },
    formFieldLabel: label,
    formFieldLabelRow: { marginBottom: '6px' },
    formFieldAction: { fontFamily: SANS, fontSize: '12.5px', fontWeight: 600, color: GREEN },
    formFieldInput: {
      height: '46px',
      padding: '0 14px',
      fontFamily: SANS,
      fontSize: '14px',
      color: INK,
      background: '#ffffff',
      border: `1px solid ${INPUT_BORDER}`,
      borderRadius: '10px',
      boxShadow: 'none',
      transition: 'border-color .15s, box-shadow .15s',
      // Same as the social buttons: Clerk's input rule outranks a plain style.
      '&&': { height: '46px', minHeight: '46px', maxHeight: 'none', borderWidth: '1px', borderStyle: 'solid', borderColor: INPUT_BORDER, boxShadow: 'none' },
      '&&:hover': { borderColor: '#C9C8C3' },
      '&&:focus': { borderColor: GREEN, boxShadow: `0 0 0 3px ${GREEN_SOFT}`, outline: 'none' },
    },
    formFieldInputShowPasswordButton: { color: INK_3, '&:hover': { color: GREEN } },
    otpCodeFieldInput: { borderColor: INPUT_BORDER, borderRadius: '10px', '&:focus': { borderColor: GREEN } },

    formButtonPrimary: { ...outlineButton, marginTop: '2px', '&::after': { display: 'none' } },
    formButtonReset: { color: GREEN, fontWeight: 600 },
    alternativeMethodsBlockButton: outlineButton,
    identityPreview: { borderRadius: '23px', border: `1px solid ${RULE}`, background: '#ffffff' },
    identityPreviewEditButton: { color: GREEN },
    backLink: { color: GREEN },

    // Clerk's footer band: transparent, and its "Don't have an account?" link
    // is replaced by the portal's own "New here?" line.
    footer: { background: 'transparent', marginTop: '4px', '& > div': { background: 'transparent' } },
    footerAction: { display: 'none' },
    footerActionLink: { color: GREEN, fontWeight: 600 },
  },
} satisfies ClerkAppearance;
