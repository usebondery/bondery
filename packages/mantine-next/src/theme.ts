import { createTheme, type MantineThemeOverride } from "@mantine/core";

const defaultTimingFunction = "ease-out";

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
    Modal: {
      defaultProps: {
        transitionProps: {
          duration: 200,
          timingFunction: defaultTimingFunction,
          transition: "fade-down",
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
    Notification: {
      classNames: {
        body: "bonderyNotificationBody",
        root: "bonderyNotification",
        title: "bonderyNotificationTitle",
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
        transitionTimingFunction: defaultTimingFunction,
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
