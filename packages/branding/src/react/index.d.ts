import type { JSX, SVGProps } from "react";
import * as React from "react";
export declare const ANTHROPIC_MARK_COLOR: "#D97757";
export declare const AnthropicIcon: (props: {
  color?: string;
  size?: number | string;
}) => JSX.Element;
export declare const BonderyIcon: (props: SVGProps<SVGSVGElement>) => JSX.Element;
export declare const BonderyIconWhite: (props: SVGProps<SVGSVGElement>) => JSX.Element;
export declare const BonderyLogotypeBlack: (props: SVGProps<SVGSVGElement>) => JSX.Element;
export declare const BonderyLogotypeWhite: (props: SVGProps<SVGSVGElement>) => JSX.Element;
export type SignInArtName =
  | "browser"
  | "connect"
  | "connect-failed"
  | "mail"
  | "mail-expired"
  | "mail-open"
  | "shield";
export type SignInArtApp =
  | "chatgpt"
  | "claude"
  | "cursor"
  | "gemini"
  | "grok"
  | "hermes"
  | "mistral"
  | "perplexity"
  | "vscode";
export declare const SignInArt: (props: {
  app?: SignInArtApp;
  name: SignInArtName;
  size: number | string;
}) => JSX.Element;
