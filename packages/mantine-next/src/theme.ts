import { createTheme, type MantineThemeOverride, type MantineTransition } from "@mantine/core";

const defaultTimingFunction = "ease-out";

/** Drops in on desktop and slides up as a sheet on a phone. `modalSheet.css` sets the variable. */
const modalTransition: MantineTransition = {
  in: { opacity: 1, transform: "translateY(0)" },
  out: { opacity: 0, transform: "var(--modal-enter-transform)" },
  transitionProperty: "transform, opacity",
};

export const bonderyTheme: MantineThemeOverride = createTheme({
  colors: {
    "branding-primary": [
      "#faedff",
      "#edd9f7",
      "#d8b1ea",
      "#c186dd",
      "#ae62d2",
      "#a34bcb",
      "#9d3fc9",
      "#8931b2",
      "#7a2aa0",
      "#6b218d",
    ],
  },
  components: {
    ActionBar: {
      defaultProps: {
        transitionProps: {
          duration: 200,
          timingFunction: defaultTimingFunction,
          transition: "pop",
        },
      },
    },
    ActionIcon: {
      classNames: { root: "button-scale-effect" },
    },
    AppShell: {
      defaultProps: {
        transitionTimingFunction: defaultTimingFunction,
      },
    },
    Avatar: {
      defaultProps: {
        radius: "md",
      },
    },
    Burger: {
      defaultProps: {
        transitionTimingFunction: defaultTimingFunction,
      },
    },
    Button: {
      classNames: { root: "button-scale-effect" },
    },
    Card: {
      defaultProps: {
        radius: "var(--mantine-radius-default)",
        shadodow: "sm",
      },
    },
    Checkbox: {
      // The scale effect must sit on the input: that is the element our hover and press rules
      // transform, so the transition belongs there too.
      classNames: { input: "checkbox-scale-effect" },
      defaultProps: {
        radius: "xl",
        size: "md",
      },
    },
    CloseButton: {
      classNames: { root: "button-scale-effect" },
    },
    Collapse: {
      defaultProps: {
        transitionTimingFunction: defaultTimingFunction,
      },
    },
    Dialog: {
      defaultProps: {
        transitionProps: {
          duration: 200,
          timingFunction: defaultTimingFunction,
          transition: "pop-top-right",
        },
      },
    },
    DrawerRoot: {
      defaultProps: {
        radius: "lg",
        transitionProps: { timingFunction: defaultTimingFunction },
      },
    },
    Input: {
      defaultProps: {
        variant: "filled",
      },
    },
    InputWrapper: {
      // The description sits below the field. `inputWrapper.css` hides it while the field shows
      // an error or a success message, so one line of helper text shows at a time.
      classNames: { description: "inputDescription" },
      defaultProps: {
        inputWrapperOrder: ["label", "input", "description", "error"],
      },
    },
    List: {
      defaultProps: {
        mt: "0",
        spacing: "0",
        type: "unordered",
        withPadding: false,
      },
    },
    Menu: {
      defaultProps: {
        shadow: "md",
      },
    },
    // Spotlight renders a Modal, so it takes this radius too.
    Modal: {
      // `modalSheet.css` turns every modal into a bottom sheet below `sm`.
      classNames: {
        body: "modalSheetBody",
        content: "modalSheetContent",
        inner: "modalSheetInner",
        root: "modalSheetRoot",
      },
      defaultProps: {
        radius: "lg",
        transitionProps: {
          duration: 200,
          timingFunction: defaultTimingFunction,
          transition: modalTransition,
        },
      },
    },
    NavLink: {
      classNames: { root: "button-scale-effect" },
      styles: {
        root: {
          borderRadius: "var(--mantine-radius-xs)",
        },
      },
    },

    Paper: {
      defaultProps: {
        radius: "md",
        shadow: "sm",
        withBorder: true,
      },
    },
    PillsInput: {
      defaultProps: {
        variant: "filled",
      },
    },
    Popover: {
      defaultProps: {
        transitionProps: {
          duration: 150,
          timingFunction: defaultTimingFunction,
          transition: "fade",
        },
      },
    },
    Progress: {
      defaultProps: {
        radius: "xl",
        transitionDuration: 500,
      },
    },
    RollingNumber: {
      defaultProps: {
        timingFunction: defaultTimingFunction,
      },
    },
    ScrollArea: {
      defaultProps: {
        offsetScrollbars: true,
        scrollbarSize: 12,
      },
    },
    ScrollAreaAutosize: {
      defaultProps: {
        offsetScrollbars: true,
        scrollbarSize: 12,
      },
    },
    SegmentedControl: {
      defaultProps: {
        radius: "xl",
        transitionTimingFunction: defaultTimingFunction,
      },
      // Mantine centers plain text only. A label with an icon is a block that fills the segment and
      // starts at its edge, so shrink the wrapper to its content and let the segment center it.
      styles: {
        innerLabel: {
          display: "inline-block",
          maxWidth: "100%",
          overflow: "hidden",
          textOverflow: "ellipsis",
          verticalAlign: "top",
        },
      },
    },
    Select: {
      defaultProps: {
        variant: "filled",
      },
    },
    Switch: {
      defaultProps: {
        withThumbIndicator: false,
      },
    },
    Textarea: {
      defaultProps: {
        variant: "filled",
      },
    },
    TextInput: {
      defaultProps: {
        variant: "filled",
      },
    },
    ThemeIcon: {
      // `variant="plain"`: the bare icon, black on light and white on dark. For glyphs such as a key.
      // Brand logos keep their own colors in every variant.
      vars: (_theme: unknown, props: { variant?: string }) => ({
        root:
          props.variant === "plain"
            ? {
                "--ti-bd": "none",
                "--ti-bg": "transparent",
                "--ti-color": "var(--mantine-color-bright)",
              }
            : {},
      }),
    },
    Title: {
      defaultProps: {
        c: "var(--mantine-color-default-color)",
      },
    },
    Tooltip: {
      defaultProps: {
        maw: 300,
        multiline: true,
        transitionProps: {
          duration: 100,
          timingFunction: defaultTimingFunction,
          transition: "fade",
        },
        w: "auto",
        withArrow: true,
      },
    },
  },
  cursorType: "pointer",
  defaultRadius: "md",
  fontFamily: "Lexend, sans-serif",
  primaryColor: "branding-primary",
});

export const primaryColor = "#a34bcb";
