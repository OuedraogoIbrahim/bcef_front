# Guide d'Intégration Frontend — Plateforme BCEF / Seatle Expertise

Bienvenue sur la documentation d'intégration Frontend pour le projet **BCEF (Seatle Expertise)**.
Ce document détaille l'architecture du projet, le modèle métier, les règles de gestion et la démarche pas-à-pas pour implémenter l'application côté Front (React / TypeScript / Vite).

---

## 1. Contexte & Modèle Métier

### 1.1 Principe Général
BCEF est une **plateforme de mise en relation pure** (B2B et B2C) dans plusieurs secteurs :
- 🚗 **Vente de véhicules** (neufs et occasions)
- 🧊 **Vente d'appareils électroménagers**
- 🚚 **Services de transport de marchandises** (fret point A -> point B)
- 🔑 **Location de véhicules** (gérée exclusivement par l'Admin BCEF pour sa flotte ou ses partenaires)
- 👨‍✈️ **Placement et affectation de chauffeurs qualifiés**

> **Règle fondamentale** : Une fois la mise en relation effectuée (contacts révélés), la négociation finale, le paiement des biens/services et la livraison s'effectuent **directement entre les parties, hors plateforme**.

### 1.2 Modèle Économique & Monétisation
La plateforme génère des revenus via deux leviers distincts :
1. **Fournisseur (Provider)** : Paie des frais fixes pour chaque publication d'annonce (montant fixé dynamiquement par l'Admin selon le type d'activité). Le paiement intervient après validation de l'annonce par l'Admin.
2. **Client (Acheteur/Demandeur)** : Paie un montant unique à vie (**Lifetime Access**) pour débloquer le droit de consulter les coordonnées directes des fournisseurs (téléphone, WhatsApp, email) et effectuer des demandes de location/chauffeur.

---

## 2. Accès à l'API & Documentation Interactive

| Ressource | URL | Description |
|---|---|---|
| **Base URL API** | `http://localhost:8000/api` | Préfixe de toutes les routes API |
| **Documentation Swagger / Scribe** | [http://localhost:8000/docs](http://localhost:8000/docs) | Documentation interactive avec test en direct |
| **Collection Postman** | `http://localhost:8000/docs.postman` | Import direct dans Postman pour tester |
| **Spécification OpenAPI JSON** | `http://localhost:8000/docs.openapi` | Pour générer des types TypeScript automatiquement |

### Comptes de Test pré-configurés
| Espace | Identifiant / Email | Mot de passe | Rôle |
|---|---|---|---|
| **Super Admin** | `admin@bcef.bf` | `Password123!` | Administrateur BCEF |
| **Fournisseur** | `fournisseur@test.bf` | `Password123!` | Vendeur de véhicules / Électroménager |
| **Client** | `client@test.bf` | `Password123!` | Acheteur particulier / Entreprise |

---

## 3. Standards Techniques & Conventions API

### 3.1 Headers HTTP obligatoires
Toutes les requêtes doivent inclure :
```http
Accept: application/json
Content-Type: application/json
```
Pour les routes protégées :
```http
Authorization: Bearer <SANCTUM_TOKEN>
```

### 3.2 Gestion des Uploads de Fichiers (Convention 2 étapes)
L'API sépare rigoureusement la création de données JSON et l'upload de médias :
1. **Étape 1** : Créer l'entité via `POST /...` avec un body `application/json` -> Vous recevez l'objet créé avec son `id`.
2. **Étape 2** : Uploader les images/fichiers via `POST /.../{id}/images` ou `POST /.../{id}/documents` avec un body `multipart/form-data` (champ `images[]` ou `document`).

### 3.3 Masquage des Coordonnées (Contact Gating)
- Dans le catalogue public (`GET /v1/client/listings`), les informations de contact fournisseur (`contact_1`, `contact_2`, `whatsapp_contact`, `email`) sont **masquées** (`null` ou masquées) pour tout visiteur ou client n'ayant pas payé l'accès (`has_lifetime_access: false`).
- Dès que le client est authentifié et possède `has_lifetime_access: true`, l'API renvoie les coordonnées complètes pour initier le contact (appel, WhatsApp, email).

### 3.4 Système de Paiement Dual (Passerelle vs Manuel)
L'API supporte deux modes de paiement (configurés dans les paramètres système de l'Admin) :
- Si `payment_gateway_active === true` : L'API génère une URL de redirection (Orange Money Web / Passerelle en ligne).
- Si `payment_gateway_active === false` : L'API retourne les instructions de paiement manuel (Numéro marchand, Code USSD, Syntaxe de transfert). Le front-end doit alors afficher ces instructions et proposer un champ pour que l'utilisateur saisisse son code/numéro de transaction.

### 3.5 Cycle de Vie d'une Annonce (Listing)
```mermaid
graph LR
    A[Brouillon / Création] --> B[pending_validation]
    B -->|Admin Rejette| C[rejected]
    B -->|Admin Valide| D[awaiting_payment]
    D -->|Fournisseur Paie| E[published]
    E -->|Expiration / Retrait| F[archived]
```

---

## 4. Guide d'Implémentation Front-End Étape par Étape

### 🧱 Étape 1 : Configuration du Client HTTP & Gestion du Token
Créez une instance Axios (ou un client Fetch) avec intercepteurs pour injecter automatiquement le token et gérer les erreurs.

```typescript
// src/lib/api-client.ts
import axios from 'axios';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api',
  headers: {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
  },
});

// Injection automatique du token Sanctum
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Gestion des erreurs globales
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
```

---

### 🌐 Étape 2 : Espace Public & Visiteur (Catalogue & Recherche)

#### 2.1 Navigation & Consultation du Catalogue
- **Route API** : `GET /v1/client/listings`
- **Filtres disponibles en query params** :
  - `category_id` : Filtrer par catégorie
  - `type` : `vehicle_sale`, `appliance_sale`, `transport`, `rental`
  - `search` : Recherche textuelle sur le titre et la description
  - `min_price` & `max_price` : Fourchette de prix
  - `location` / `city` : Ville ou région
  - `page` & `per_page` : Pagination

- **Détail d'une annonce** : `GET /v1/client/listings/{id}`
- **Liste des catégories** : `GET /v1/client/categories`

#### 2.2 Logique d'affichage du bouton de contact
Sur la page de détail d'une annonce :
1. Si l'utilisateur **n'est pas connecté** :
   - Bouton `Afficher les coordonnées` -> Ouvre une modale incitant à se connecter / s'inscrire.
2. Si l'utilisateur **est connecté mais `has_lifetime_access === false`** :
   - Bouton `Débloquer les contacts (Accès à vie)` -> Redirige vers la page/modale de paiement d'activation.
3. Si l'utilisateur **est connecté et `has_lifetime_access === true`** :
   - Afficher les boutons d'action directe :
     - 📞 Téléphone (`tel:+226...`)
     - 💬 WhatsApp (`https://wa.me/226...`)
     - ✉️ Email (`mailto:...`)

---

### 👤 Étape 3 : Espace Client (Acheteur / Particulier / Entreprise)

#### 3.1 Authentification Client
- **Inscription** : `POST /v1/client/auth/register`
  ```json
  {
    "name": "Jean Dupont",
    "email": "jean@example.com",
    "phone": "+22670000000",
    "password": "Password123!",
    "password_confirmation": "Password123!",
    "account_type": "individual" // ou "company"
  }
  ```
- **Connexion** : `POST /v1/client/auth/login`
- **Profil connecté** : `GET /v1/client/auth/me`
- **Déconnexion** : `POST /v1/client/auth/logout`

#### 3.2 Activation du Compte à Vie (Lifetime Access)
- **Initier le paiement d'activation** : `POST /v1/client/payments/activate`
  - Body : `{ "payment_method": "orange_money", "phone_number": "+22670000000" }`
  - Réponse : Retourne l'URL de paiement ou les instructions manuelles + statut de la transaction.
- **Historique des paiements client** : `GET /v1/client/payments/my-payments`

#### 3.3 Demandes de Location de Véhicule avec Chauffeur
- **Envoyer une demande** : `POST /v1/client/rentals/requests`
  - Body : `{ "rental_listing_id": 1, "start_date": "2026-10-01", "end_date": "2026-10-05", "need_driver": true, "notes": "Trajet Ouaga - Bobo" }`
- **Mes demandes en cours** : `GET /v1/client/rentals/my-requests`

---

### 🏢 Étape 4 : Espace Fournisseur (Provider)

> **Rappel** : Le compte fournisseur est initialement créé par l'Admin. Le fournisseur reçoit ses accès et se connecte.

#### 4.1 Connexion Fournisseur
- **Connexion** : `POST /v1/provider/auth/login`
- **Mon profil & Entreprise** : `GET /v1/provider/company/profile`

#### 4.2 Soumission du Dossier KYC (Conformité)
Si le statut KYC de l'entreprise est `unsubmitted` ou `rejected` :
1. **Étape 1 - Informations administratives** :
   - `POST /v1/provider/kyc/submit`
   - Body : `{ "ifu_number": "00123456X", "rccm_number": "BF OUA 2024 B 1234", "legal_status": "SARL", "address": "Ouagadougou, Zone 1" }`
2. **Étape 2 - Upload des pièces justificatives** :
   - `POST /v1/provider/kyc/documents` (`multipart/form-data`)
   - Champs : `document_type` (`rccm`, `ifu_certificate`, `id_card`, etc.), `file`.

#### 4.3 Création & Publication d'une Annonce (Listing)
1. **Étape 1 - Données de l'annonce** :
   - `POST /v1/provider/listings`
   ```json
   {
     "category_id": 2,
     "type": "vehicle_sale",
     "title": "Toyota Hilux 2022 Double Cabine",
     "description": "Véhicule en parfait état, climatisé, diesel, boîte manuelle...",
     "price": 18500000,
     "location": "Ouagadougou",
     "attributes": {
       "brand": "Toyota",
       "model": "Hilux",
       "year": 2022,
       "mileage": 45000,
       "transmission": "manual",
       "fuel": "diesel"
     }
   }
   ```
2. **Étape 2 - Upload des photos** :
   - `POST /v1/provider/listings/{listing_id}/images` (`multipart/form-data`)
   - Body : `images[]` (fichiers JPG/PNG, jusqu'à 5-10 photos).

3. **Étape 3 - Paiement des frais de publication** :
   - Une fois l'annonce validée par l'Admin, son statut passe à `awaiting_payment`.
   - Le fournisseur clique sur `Payer la publication` -> `POST /v1/provider/listings/{id}/pay`.
   - Après confirmation du paiement, l'annonce passe automatiquement à `published`.

#### 4.4 Gestion des Annonces Fournisseur
- **Lister mes annonces** : `GET /v1/provider/listings` (avec filtres par statut : `pending_validation`, `awaiting_payment`, `published`, etc.)
- **Modifier une annonce** : `PUT /v1/provider/listings/{id}` (gratuit, ne nécessite pas de nouveau paiement)
- **Supprimer une annonce** : `DELETE /v1/provider/listings/{id}`

---

### 🛡️ Étape 5 : Espace Back-Office Administrateur (BCEF Admin)

#### 5.1 Authentification & Dashboard
- **Connexion** : `POST /v1/admin/auth/login`
- **Statistiques globales** : `GET /v1/admin/dashboard/stats`
  - Total revenus (Paiements clients + Frais publications fournisseurs)
  - Nombre d'utilisateurs par rôle
  - Annonces en attente de modération (`pending_validation`)
  - Dossiers KYC en attente

#### 5.2 Gestion des Fournisseurs & Entreprises
- **Créer une entreprise fournisseur** : `POST /v1/admin/companies`
- **Créer un utilisateur rattaché** : `POST /v1/admin/users`
- **Valider / Rejeter un KYC** :
  - `POST /v1/admin/kyc/{company_id}/validate`
  - `POST /v1/admin/kyc/{company_id}/reject` (avec motif de rejet)

#### 5.3 Modération des Annonces Fournisseurs
- **Annonces en attente** : `GET /v1/admin/listings?status=pending_validation`
- **Valider une annonce** : `POST /v1/admin/listings/{id}/validate` -> Passe à `awaiting_payment` (notifie le fournisseur).
- **Rejeter une annonce** : `POST /v1/admin/listings/{id}/reject` (avec motif).

#### 5.4 Gestion des Locations de Véhicules (Exclusivité Admin)
L'administrateur crée et gère l'ensemble des offres de location :
- **Créer une offre de location** : `POST /v1/admin/rental-listings` (Définit si le véhicule appartient à BCEF ou à un partenaire, tarif journalier, caution, etc.)
- **Upload des photos du véhicule** : `POST /v1/admin/rental-listings/{id}/images`

#### 5.5 Gestion des Chauffeurs & Affectations
- **CRUD Chauffeurs** : `GET/POST/PUT/DELETE /v1/admin/drivers` (Permis, spécialité : véhicule léger, lourd, engin).
- **Affecter un chauffeur à une mission/client** : `POST /v1/admin/driver-assignments`

#### 5.6 Paramétrage de la Plateforme (Settings)
- **Gestion dynamique des catégories** : `GET/POST/PUT/DELETE /v1/admin/categories`
- **Tarification des publications** : `GET/PUT /v1/admin/pricing-settings` (fixe le prix par type : véhicule, électroménager, transport)
- **Configuration des paiements** : `GET/PUT /v1/admin/payment-settings` (Active/Désactive la passerelle automatique, configure les coordonnées Orange Money manuelles).

---

## 5. Structure des Réponses d'Erreurs API

L'API renvoie des réponses HTTP standardisées.

### 5.1 Erreur de Validation (HTTP 422 Unprocessable Entity)
Renvoyée lorsque des champs requis manquent ou sont invalides :
```json
{
  "message": "The given data was invalid.",
  "errors": {
    "email": [
      "Le champ email est obligatoire.",
      "L'adresse email doit être valide."
    ],
    "password": [
      "Le mot de passe doit contenir au moins 8 caractères."
    ]
  }
}
```
> **Conseil Frontend** : Mapper l'objet `errors` directement sur vos formulaires (ex: React Hook Form / Formik / Shadcn Form).

### 5.2 Erreur d'Authentification (HTTP 401 Unauthorized)
```json
{
  "message": "Unauthenticated."
}
```

### 5.3 Erreur de Droits (HTTP 403 Forbidden)
```json
{
  "message": "Action non autorisée. Votre statut ne permet pas cette opération."
}
```

---

## 6. Architecture Recommandée pour l'Application Frontend

```
frontend/src/
├── assets/             # Images, logos, icônes
├── components/         # Composants UI réutilisables (Shadcn UI)
│   ├── ui/             # Button, Input, Modal, Table, etc.
│   ├── layout/         # Header, Footer, Sidebar, Navbar
│   └── shared/         # ListingCard, CategoryBadge, PriceTag
├── hooks/              # Custom React Hooks (useAuth, useListings, etc.)
├── lib/
│   ├── api-client.ts   # Configuration Axios avec interceptors
│   └── utils.ts        # Fonctions utilitaires (formatPrice, formatDate)
├── pages/              # Vues principales découpées par espace
│   ├── public/         # Accueil, Catalogue, Détail Annonce, Contact
│   ├── client/         # Dashboard Client, Mes Paiements, Mes Demandes
│   ├── provider/       # Dashboard Fournisseur, Mes Annonces, KYC, Profil
│   └── admin/          # Back-Office Admin (Dashboard, Validations, Tarifs, Chauffeurs)
├── routes/             # Configuration des routes (React Router) + ProtectedRoutes
├── stores/ ou context/ # État global (AuthContext, Cart/FilterContext)
└── types/              # Définitions TypeScript (User, Listing, Company, Payment)
```

---

## 7. Checklist de Démarrage Rapide

- [ ] Cloner / ouvrir le dossier `frontend`
- [ ] Configurer le `.env` avec `VITE_API_URL=http://localhost:8000/api`
- [ ] Lancer le serveur backend (`php artisan serve`)
- [ ] Lancer le serveur frontend (`pnpm dev` ou `npm run dev`)
- [ ] Consulter la documentation interactive à [http://localhost:8000/docs](http://localhost:8000/docs)
- [ ] Tester les connexions avec les 3 comptes de test fournis ci-dessus
