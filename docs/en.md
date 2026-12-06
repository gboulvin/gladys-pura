# Pura

Pura connected fragrance diffusers: intensity, night light, refill level

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Pura** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Pura diffusers have no local API: Gladys reaches them through the **Pura cloud**, with the account of the Pura app.

1. Open the **Configuration** tab and enter the **e-mail** and the **password** of your Pura account. They stay in Gladys and are only sent to Pura.
2. Optional: **Low refill threshold (%)**, the level at which the _Refill low_ trigger fires (15 by default).
3. Save: the status shows whether Pura accepted the sign-in. Then open the **Discovery** tab and add your diffusers.

## Usage

Each diffuser (Home, Plus, Mini, Luxe) becomes a device with:

- **Diffusion**: on starts the first loaded vial, off stops everything;
- **Intensity** (0 to 10): 0 stops, 1 to 10 sets the running vial;
- **Night light** and its **brightness** (models with a night light);
- **Refill level** of each loaded vial, in %.

Values are refreshed every minute. Pura Car diffusers work over Bluetooth only and are not supported.

## Scenes and dashboards

- **Trigger** _Refill low_: fires once when a vial falls to the threshold. Filter by diffuser; variables: diffuser name, slot, fragrance, remaining %.
- **Action** _Set the diffusion intensity_ (0 = stop, 1 to 10), _Stop a diffuser_ and _Control the night light_ (on/off, optional brightness 1 to 10). Each returns `success`: false when the diffuser has no vial or no night light.
- **Widget** _Pura diffusers_: state of each diffuser, live intensity and refill tiles, and a **Stop all** button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-pura/issues).
