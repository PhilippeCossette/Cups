# Cups

A loyalty and membership product sold to independent cafés: each café gets its own branded customer app, a dashboard for its owner, and a staff page, all served from one shared product.

## People

**Café**:
An independent café that uses the product; the unit everything else belongs to.
_Avoid_: tenant (outside code), shop, store, organization, client

**Owner**:
The person who runs a **Café** in the product: sets it up, publishes it, pays its **Subscription**.
_Avoid_: admin, manager, user

**Staff**:
An employee of a **Café** who credits and looks up **Members** at the counter.
_Avoid_: barista (as a role name), employee, cashier

**Member**:
A regular customer of one **Café** who collects stamps and points in its **Customer app**.
_Avoid_: customer (ambiguous), user, client

## Surfaces

**Customer app**:
A **Café**'s branded app that its **Members** use on their phones.
_Avoid_: custom app, member app, storefront

**Café link**:
The public address of a **Café**'s **Customer app**, the one printed on its QR codes.
_Avoid_: URL, slug (outside code), page

**Dashboard**:
Where an **Owner** sets up and runs their **Café**. Never wears the café's brand.
_Avoid_: admin panel, back office

**Staff page**:
The minimal counter screen **Staff** use to scan or find a **Member**.
_Avoid_: POS, scanner app

## Café lifecycle

**Draft**:
A **Café** still being set up by its **Owner**; hidden from the public.
_Avoid_: unpublished, pending

**Publish**:
The **Owner**'s act of starting a **Subscription**, which turns a **Draft** into an **Active** café.
_Avoid_: launch, go live, activate

**Active**:
A published **Café** whose **Subscription** is in good standing (trial included); its **Customer app** is public.
_Avoid_: live, published (as a state)

**Suspended**:
A once-**Active** **Café** whose **Subscription** ended; hidden again until the **Owner** pays.
_Avoid_: disabled, deactivated, cancelled

## Billing

**Subscription**:
What a **Café** pays us monthly to stay **Active**.
_Avoid_: membership, plan (for the ongoing relationship), license

**Trial**:
The free first period of a **Subscription**; the **Café** is **Active** during it.
_Avoid_: free tier, free plan

**Membership**:
A **Member**'s status in a **Café**'s club. Unrelated to the **Café**'s **Subscription**.
_Avoid_: subscription (for members)
