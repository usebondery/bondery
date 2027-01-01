import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { countItems } from "#DataTable/countItems.js";
import { DataTable } from "#DataTable/DataTable.js";
import { groupRows } from "#DataTable/groupRows.js";
import type { DataTableProps, PhoneListOptions } from "#DataTable/types.js";

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [
  { id: "1", name: "Ada" },
  { id: "2", name: "Alan" },
  { id: "3", name: "Grace" },
];
const PHONE_LIST: PhoneListOptions<Row> = {
  getGroupLabel: (row) => row.name.slice(0, 1),
  getHref: (row) => `/people/${row.id}`,
  getTitle: (row) => row.name,
  labels: { done: "Done", select: "Select" },
  renderAvatar: () => null,
};

function render(props: Partial<DataTableProps<Row>> = {}): string {
  const table = createElement(DataTable<Row>, {
    columns: [{ key: "name", label: "Name", render: (row) => row.name, visible: true }],
    data: ROWS,
    getRowId: (row) => row.id,
    labels: {
      columnVisibility: {
        buttonLabel: "",
        hiddenSection: "",
        noHidden: "",
        noVisible: "",
        visibleSection: "",
      },
      emptyStateMessage: "No people found",
      formatTotalCount: (count) => `${count} people`,
      searchPlaceholder: "",
      sort: { buttonLabel: "" },
    },
    onSelectOne: () => undefined,
    phoneList: PHONE_LIST,
    selectedIds: new Set<string>(),
    ...props,
  });
  return renderToStaticMarkup(createElement(MantineProvider, null, table));
}

describe("data table", () => {
  it("counts every match, not the rows loaded so far", () => {
    const html = render({ totalCount: 248 });
    assert.equal(html.includes("248 people"), true);
    assert.equal(html.includes("3 people"), false);
  });

  it("counts the rows when the caller has all of them", () => {
    assert.equal(render().includes("3 people"), true);
  });

  it("keeps the photo under the check, so that a selection can fade", () => {
    const html = render({
      phoneList: { ...PHONE_LIST, renderAvatar: (row) => `photo-${row.id}` },
      selectedIds: new Set(["2"]),
    });
    assert.equal(html.match(/class="phoneListRow" data-selected="true"/gu)?.length, 1);
    assert.equal(html.match(/phoneListCheck/gu)?.length, ROWS.length);
    assert.equal(html.includes("photo-2"), true);
  });

  it("puts both layouts in the server HTML, so CSS alone decides the first paint", () => {
    const html = render();
    assert.equal(html.includes("<table"), true);
    assert.equal(html.includes('href="/people/3"'), true);
    assert.equal(html.match(/phoneListHeading/gu)?.length, 2);
  });

  it("offers no selection when there is nobody to select", () => {
    const html = render({ data: [] });
    assert.equal(html.includes("No people found"), true);
    assert.equal(html.includes("Select<"), false);
  });
});

describe("countItems", () => {
  const rows = [
    { id: "home", personId: "ada" },
    { id: "work", personId: "ada" },
    { id: "alan", personId: "alan" },
  ];
  const options = { data: rows, getRowId: (row: { id: string }) => row.id };

  it("counts every row when rows are the items", () => {
    assert.equal(countItems({ ...options, rowIds: ["home", "work"] }), 2);
  });

  it("counts an item with several rows once, and keeps a row that a search has hidden", () => {
    const getCountId = (row: { personId: string }) => row.personId;
    assert.equal(countItems({ ...options, getCountId, rowIds: ["home", "work", "alan"] }), 2);
    assert.equal(countItems({ ...options, getCountId, rowIds: ["home", "grace"] }), 2);
  });
});

describe("groupRows", () => {
  it("starts a group where the heading changes and keeps the row order", () => {
    const groups = groupRows(ROWS, (row) => row.name.slice(0, 1));
    assert.deepEqual(
      groups.map(({ label, rows }) => [label, rows.map(({ index }) => index)]),
      [
        ["A", [0, 1]],
        ["G", [2]],
      ],
    );
  });

  it("makes one group without a heading when rows have none", () => {
    assert.deepEqual(
      groupRows(ROWS).map(({ label, rows }) => [label, rows.length]),
      [[null, 3]],
    );
  });
});
