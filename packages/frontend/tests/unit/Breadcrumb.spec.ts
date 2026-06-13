import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import Breadcrumb from "@/components/explorer/Breadcrumb.vue";

const items = [
  { id: 1, name: "Documents" },
  { id: 2, name: "Work" },
  { id: 3, name: "Reports" },
];

describe("Breadcrumb", () => {
  it("renders a crumb per path segment", () => {
    const wrapper = mount(Breadcrumb, { props: { items } });
    expect(wrapper.findAll("[data-testid=crumb]")).toHaveLength(3);
  });

  it("makes ancestors clickable but not the current folder", () => {
    const wrapper = mount(Breadcrumb, { props: { items } });
    // Two ancestors are buttons; the current folder is plain text.
    expect(wrapper.findAll("button.crumb")).toHaveLength(2);
  });

  it("emits navigate with the folder id when an ancestor is clicked", async () => {
    const wrapper = mount(Breadcrumb, { props: { items } });
    await wrapper.findAll("button.crumb")[0]!.trigger("click");
    expect(wrapper.emitted("navigate")![0]).toEqual([1]);
  });
});
