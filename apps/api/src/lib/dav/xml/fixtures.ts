/**
 * Request bodies as real CardDAV clients send them. The XML parser tests and the route tests
 * share these, so a client change is recorded in one place. Test code only.
 */

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';

/** macOS Contacts: discovery on the root with prefix `A:`. */
export const MACOS_PRINCIPAL = `${XML_DECLARATION}
<A:propfind xmlns:A="DAV:">
  <A:prop>
    <A:current-user-principal/>
    <A:principal-URL/>
    <A:resourcetype/>
  </A:prop>
</A:propfind>`;

/** iOS: home set lookup, CardDAV prefix `B:`. */
export const IOS_HOME_SET = `${XML_DECLARATION}
<A:propfind xmlns:A="DAV:" xmlns:B="urn:ietf:params:xml:ns:carddav">
  <A:prop>
    <B:addressbook-home-set/>
    <A:displayname/>
  </A:prop>
</A:propfind>`;

/** DAVx5: address-book properties. The prefixes are parameters so a test can swap them. */
export function davx5AddressBook(d: string, c: string, srv: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<${d}:propfind xmlns:${d}="DAV:" xmlns:${c}="urn:ietf:params:xml:ns:carddav" xmlns:${srv}="http://calendarserver.org/ns/">
  <${d}:prop>
    <${d}:resourcetype/>
    <${d}:displayname/>
    <${c}:addressbook-description/>
    <${d}:current-user-privilege-set/>
    <${srv}:getctag/>
    <${d}:sync-token/>
    <${d}:supported-report-set/>
    <${c}:supported-address-data/>
  </${d}:prop>
</${d}:propfind>`;
}

export const DAVX5_ADDRESS_BOOK = davx5AddressBook("d", "card", "cs");

/** Thunderbird: `DAV:` as the default namespace, other namespaces on short prefixes. */
export const THUNDERBIRD_HOME_SET = `<?xml version="1.0"?>
<propfind xmlns="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav">
  <prop>
    <c:addressbook-home-set/>
    <current-user-principal/>
  </prop>
</propfind>`;

/** iOS and macOS: the Depth 1 listing request and the multiget with a versioned address-data. */
export const IOS_CARD_LISTING = `${XML_DECLARATION}
<A:propfind xmlns:A="DAV:">
  <A:prop>
    <A:getetag/>
    <A:getcontenttype/>
    <A:resourcetype/>
  </A:prop>
</A:propfind>`;

export function iosMultiget(hrefs: string[]): string {
  return `${XML_DECLARATION}
<B:addressbook-multiget xmlns:A="DAV:" xmlns:B="urn:ietf:params:xml:ns:carddav">
  <A:prop>
    <A:getetag/>
    <B:address-data content-type="text/vcard" version="3.0"/>
  </A:prop>
${hrefs.map((href) => `  <A:href>${href}</A:href>`).join("\n")}
</B:addressbook-multiget>`;
}

/** DAVx5: multiget with `card:` and `d:` prefixes and a bare address-data. */
export function davx5Multiget(hrefs: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<card:addressbook-multiget xmlns:card="urn:ietf:params:xml:ns:carddav" xmlns:d="DAV:">
  <d:prop><d:getcontenttype/><d:getetag/><card:address-data/></d:prop>
${hrefs.map((href) => `  <d:href>${href}</d:href>`).join("\n")}
</card:addressbook-multiget>`;
}

/** Thunderbird: default namespace is CardDAV, `DAV:` has a prefix. */
export function thunderbirdMultiget(hrefs: string[]): string {
  return `<addressbook-multiget xmlns="urn:ietf:params:xml:ns:carddav" xmlns:D="DAV:">
  <D:prop><D:getetag/><address-data/></D:prop>
${hrefs.map((href) => `  <D:href>${href}</D:href>`).join("\n")}
</addressbook-multiget>`;
}

export const SYNC_INITIAL = `${XML_DECLARATION}
<d:sync-collection xmlns:d="DAV:">
  <d:sync-token/>
  <d:sync-level>1</d:sync-level>
  <d:prop><d:getetag/></d:prop>
</d:sync-collection>`;

export const SYNC_WITH_TOKEN = `${XML_DECLARATION}
<D:sync-collection xmlns:D="DAV:">
  <D:sync-token>https://usebondery.com/ns/sync/g1-42</D:sync-token>
  <D:sync-level>1</D:sync-level>
  <D:limit><D:nresults>100</D:nresults></D:limit>
  <D:prop><D:getetag/><D:getcontenttype/></D:prop>
</D:sync-collection>`;

/** An addressbook-query with a text filter and a result limit. */
export function addressbookQuery(limit: number): string {
  return `${XML_DECLARATION}
<C:addressbook-query xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:carddav">
  <D:prop><D:getetag/><C:address-data><C:prop name="FN"/></C:address-data></D:prop>
  <C:filter test="anyof">
    <C:prop-filter name="FN">
      <C:text-match collation="i;unicode-casemap" match-type="contains">anna</C:text-match>
    </C:prop-filter>
  </C:filter>
  <C:limit><C:nresults>${limit}</C:nresults></C:limit>
</C:addressbook-query>`;
}
