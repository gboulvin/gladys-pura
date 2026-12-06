# Pura

Diffuseurs de parfum Pura : intensité, veilleuse et niveau de recharge

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **Pura** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Les diffuseurs Pura n'ont pas d'API locale : Gladys les joint par le **cloud Pura**, avec le compte de l'application Pura.

1. Ouvrez l'onglet **Configuration** et saisissez l'**e-mail** et le **mot de passe** de votre compte Pura. Ils restent dans Gladys et ne sont envoyés qu'à Pura.
2. Facultatif : **Seuil de recharge faible (%)**, le niveau auquel part le déclencheur _Recharge faible_ (15 par défaut).
3. Enregistrez : le statut indique si Pura a accepté la connexion. Ouvrez ensuite l'onglet **Découverte** et ajoutez vos diffuseurs.

## Utilisation

Chaque diffuseur (Home, Plus, Mini, Luxe) devient un appareil avec :

- **Diffusion** : allumer lance le premier flacon chargé, éteindre arrête tout ;
- **Intensité** (0 à 10) : 0 arrête, 1 à 10 règle le flacon en cours ;
- **Veilleuse** et sa **luminosité** (modèles avec veilleuse) ;
- **Niveau de recharge** de chaque flacon chargé, en %.

Les valeurs sont rafraîchies chaque minute. Les diffuseurs Pura Car fonctionnent en Bluetooth uniquement et ne sont pas pris en charge.

## Scènes et tableaux de bord

- **Déclencheur** _Recharge faible_ : part une fois quand un flacon atteint le seuil. Filtre par diffuseur ; variables : nom du diffuseur, emplacement, parfum, reste en %.
- **Actions** _Régler l'intensité de diffusion_ (0 = arrêt, 1 à 10), _Arrêter un diffuseur_ et _Piloter la veilleuse_ (allumée/éteinte, luminosité 1 à 10 facultative). Chacune renvoie `success` : faux si le diffuseur n'a ni flacon ni veilleuse.
- **Widget** _Diffuseurs Pura_ : état de chaque diffuseur, tuiles d'intensité et de niveau en direct, et un bouton **Tout arrêter**.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez un ticket sur le [dépôt GitHub](https://github.com/gboulvin/gladys-pura/issues).
