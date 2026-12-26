import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';

/**
 * primary: the one main action. secondary: other actions. text: small ones, in a row or a sentence.
 * pencil: undoes something that is only calculated ("Radieren").
 */
export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'pencil';

const BASE =
  'text-center font-semibold transition-transform duration-[120ms] ease-out disabled:cursor-default disabled:text-bleistift';
const BLOCK =
  'inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[4px] border-2 border-tinte px-[18px] py-1.5 not-disabled:active:scale-[.96] disabled:border-dashed disabled:border-bleistift disabled:bg-blatt';
const TEXT =
  'inline-flex min-h-11 items-center gap-1.5 underline decoration-[1.5px] underline-offset-4 disabled:decoration-dashed not-disabled:active:bg-taste pointer-fine:not-disabled:hover:decoration-[2.5px]';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: `${BLOCK} bg-tinte text-auf-tinte`,
  secondary: `${BLOCK} text-tinte`,
  text: `${TEXT} text-tinte`,
  pencil: `${TEXT} text-bleistift`,
};

/** The same look for a link. */
export function buttonClass(variant: ButtonVariant = 'secondary', className?: string): string {
  return cx(BASE, VARIANTS[variant], className);
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** For a choice between buttons: sets aria-pressed and fills the pressed one. */
  pressed?: boolean;
}

export function Button({ variant = 'secondary', pressed, className, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={buttonClass(pressed ? 'primary' : variant, className)}
      {...rest}
    />
  );
}

/** 44 px square for a single icon. `aria-label` is required because there is no text. */
export function IconButton({
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { 'aria-label': string }) {
  return (
    <button
      type="button"
      className={cx(
        'grid size-11 shrink-0 place-items-center rounded-[4px] text-tinte transition-transform duration-[120ms] ease-out not-disabled:active:scale-[.96] disabled:opacity-50 pointer-fine:not-disabled:hover:bg-taste',
        className
      )}
      {...rest}
    />
  );
}
