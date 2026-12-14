/** A synthetic `PolarisProfilePageContentQuery` response. The profile is invented. */
export const FULL_RESPONSE = {
  data: {
    user: {
      address_street: "1 Test Street",
      biography: "Fresh bread, invented daily.",
      category: "Bakery",
      city_name: "Exampleville",
      full_name: "Mira Example",
      hd_profile_pic_url_info: { url: "https://img.example/hd.jpg" },
      profile_pic_url: "https://img.example/small.jpg",
      username: "mira.example",
      zip: "12345",
    },
  },
};

/** A personal profile: no category, no address, no HD picture. */
export const SPARSE_RESPONSE = {
  data: {
    user: {
      biography: "",
      full_name: "",
      profile_pic_url: "https://img.example/small.jpg",
      username: "noor.example",
    },
  },
};

/** Valid JSON from another query. It has a username but none of the profile markers. */
export const UNRELATED_RESPONSE = { data: { viewer: { username: "mira.example" } } };
