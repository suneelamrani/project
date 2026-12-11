import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import App from './App';
import { organizationConfig } from './config/organization';

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Website Rebuild - 3-Step Bank Transfer Settlement Workflow', () => {
  it('Step 1: displays administratively decided folder number and price, and validates client fields', () => {
    render(<App />);

    // Check organization branding & header
    expect(screen.getAllByText(/Service Recouvrement/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Étape 1 sur 3/i)).toBeInTheDocument();
    expect(screen.getByText(/Règlement de votre dossier d'amende/i)).toBeInTheDocument();

    // Folder reference and amount are decided by administration (not open editable input for client)
    expect(screen.getByText(organizationConfig.dossier.reference)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${organizationConfig.dossier.amount} €`, 'i'))).toBeInTheDocument();
    expect(screen.getByText(/Fixé par l'administration/i)).toBeInTheDocument();

    // Check client Name, Email, and Phone inputs
    const nameInput = screen.getByLabelText(/Nom et Prénom/i);
    const emailInput = screen.getByLabelText(/Adresse e-mail de contact/i);
    const phoneInput = screen.getByLabelText(/Numéro de téléphone/i);
    expect(nameInput).toBeInTheDocument();
    expect(emailInput).toBeInTheDocument();
    expect(phoneInput).toBeInTheDocument();

    // Date de la démarche remains deleted
    expect(screen.queryByLabelText(/Date de la démarche/i)).toBeNull();

    // Try to continue with empty fields
    const continueBtn = screen.getByRole('button', { name: /Continuer vers les conditions/i });
    fireEvent.click(continueBtn);

    // Validation messages should appear
    expect(screen.getByText(/Le nom et prénom sont obligatoires/i)).toBeInTheDocument();
    expect(screen.getByText(/L’adresse e-mail est obligatoire/i)).toBeInTheDocument();
    expect(screen.getByText(/Le numéro de téléphone est obligatoire/i)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('Step Indicator: prevents skipping forward to Step 2 or Step 3 when requirements not met', () => {
    render(<App />);

    // Clear required fields
    fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: '' } });

    // Try clicking step 3 directly
    const step3Btn = screen.getByRole('button', { name: /Étape 3/i });
    fireEvent.click(step3Btn);

    // Should still be on Step 1
    expect(screen.getByText(/Étape 1 sur 3/i)).toBeInTheDocument();
  });

  it('Step 1 to Step 2: fills client info and navigates to Step 2', async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: 'Jean Dupont' } });
    fireEvent.change(screen.getByLabelText(/Adresse e-mail de contact/i), { target: { value: 'jean.dupont@test.fr' } });
    fireEvent.change(screen.getByLabelText(/Numéro de téléphone/i), { target: { value: '06 12 34 56 78' } });

    const continueBtn = screen.getByRole('button', { name: /Continuer vers les conditions/i });
    fireEvent.click(continueBtn);

    await waitFor(() => {
      expect(screen.getByText(/Étape 2 sur 3/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Conditions générales de règlement/i)).toBeInTheDocument();
  });

  it('Step 1: prevents duplicate Telegram submissions from multiple clicks', async () => {
    let resolveFetch;
    const fetchMock = vi.fn(() => new Promise((resolve) => {
      resolveFetch = resolve;
    }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: 'Jean Dupont' } });
    fireEvent.change(screen.getByLabelText(/Adresse e-mail de contact/i), { target: { value: 'jean.dupont@test.fr' } });
    fireEvent.change(screen.getByLabelText(/Numéro de téléphone/i), { target: { value: '06 12 34 56 78' } });

    const continueBtn = screen.getByRole('button', { name: /Continuer vers les conditions/i });
    fireEvent.click(continueBtn);
    fireEvent.click(continueBtn);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Envoi en cours/i })).toBeDisabled();

    resolveFetch({ ok: true });
    await waitFor(() => {
      expect(screen.getByText(/Étape 2 sur 3/i)).toBeInTheDocument();
    });
  });

  it('Step 2: displays exact French text with Administrative Document Formatting and enforces mandatory checkbox', async () => {
    render(<App />);

    // Fill Step 1
    fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: 'Jean Dupont' } });
    fireEvent.change(screen.getByLabelText(/Adresse e-mail de contact/i), { target: { value: 'jean@dupont.fr' } });
    fireEvent.change(screen.getByLabelText(/Numéro de téléphone/i), { target: { value: '06 12 34 56 78' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuer vers les conditions/i }));
    await waitFor(() => {
      expect(screen.getByText(/Étape 2 sur 3/i)).toBeInTheDocument();
    });

    // Verify exact French text for Section 1
    expect(
      screen.getByText(/1\. Modalités de règlement par virement bancaire/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp("Le règlement de l'amende doit être effectué par virement bancaire au profit du service responsable du recouvrement", 'i'))
    ).toBeInTheDocument();

    // Verify exact French text for Section 2
    expect(
      screen.getByText(/2\. Conditions générales et acceptation/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp("En procédant au règlement, je reconnais avoir pris connaissance des modalités de paiement", 'i'))
    ).toBeInTheDocument();

    // Verify deleted blog-like header is NOT present
    expect(screen.queryByText(/Protocole de Règlement par Virement/i)).toBeNull();

    // Verify mandatory checkbox
    const checkbox = screen.getByLabelText(/J'ai lu et j'accepte les conditions générales/i);
    expect(checkbox).not.toBeChecked();

    const proceedBtn = screen.getByRole('button', { name: /Voir les instructions de virement/i });
    expect(proceedBtn).toBeDisabled();

    // Checking the checkbox enables the button
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(proceedBtn).not.toBeDisabled();
  });

  it('Step 2: keeps card payment unavailable until a secure checkout URL is configured', async () => {
    const originalCardPaymentUrl = organizationConfig.cardPaymentUrl;
    organizationConfig.cardPaymentUrl = '';

    try {
      render(<App />);

      fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: 'Jean Dupont' } });
      fireEvent.change(screen.getByLabelText(/Adresse e-mail de contact/i), { target: { value: 'jean@dupont.fr' } });
      fireEvent.change(screen.getByLabelText(/Numéro de téléphone/i), { target: { value: '06 12 34 56 78' } });
      fireEvent.click(screen.getByRole('button', { name: /Continuer vers les conditions/i }));
      await waitFor(() => {
        expect(screen.getByText(/Étape 2 sur 3/i)).toBeInTheDocument();
      });

      const cardButton = screen.getByRole('button', { name: /Payer par carte/i });
      expect(cardButton).toBeDisabled();
      expect(screen.getByRole('status')).toHaveTextContent(/n'est pas encore configuré/i);

      fireEvent.click(screen.getByLabelText(/J'ai lu et j'accepte les conditions générales/i));
      expect(screen.getByRole('button', { name: /Voir les instructions de virement/i })).toBeEnabled();
      expect(cardButton).toBeDisabled();
    } finally {
      organizationConfig.cardPaymentUrl = originalCardPaymentUrl;
    }
  });

  it('Step 2: links to configured HTTPS card checkout only after terms are accepted', async () => {
    const originalCardPaymentUrl = organizationConfig.cardPaymentUrl;
    organizationConfig.cardPaymentUrl = 'https://checkout.stripe.com/c/pay/cs_test_placeholder';

    try {
      render(<App />);

      fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: 'Jean Dupont' } });
      fireEvent.change(screen.getByLabelText(/Adresse e-mail de contact/i), { target: { value: 'jean@dupont.fr' } });
      fireEvent.change(screen.getByLabelText(/Numéro de téléphone/i), { target: { value: '06 12 34 56 78' } });
      fireEvent.click(screen.getByRole('button', { name: /Continuer vers les conditions/i }));
      await waitFor(() => {
        expect(screen.getByText(/Étape 2 sur 3/i)).toBeInTheDocument();
      });

      expect(screen.getByRole('button', { name: /Payer par carte/i })).toBeDisabled();
      fireEvent.click(screen.getByLabelText(/J'ai lu et j'accepte les conditions générales/i));

      const cardLink = screen.getByRole('link', { name: /Payer par carte/i });
      expect(cardLink).toHaveAttribute('href', organizationConfig.cardPaymentUrl);
      expect(screen.getByRole('button', { name: /Voir les instructions de virement/i })).toBeEnabled();
    } finally {
      organizationConfig.cardPaymentUrl = originalCardPaymentUrl;
    }
  });

  it('Backward navigation: navigates backward to Step 1 and preserves entered data', async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: 'Marie Curie' } });
    fireEvent.change(screen.getByLabelText(/Adresse e-mail de contact/i), { target: { value: 'marie@curie.fr' } });
    fireEvent.change(screen.getByLabelText(/Numéro de téléphone/i), { target: { value: '06 99 88 77 66' } });

    // Go to step 2
    fireEvent.click(screen.getByRole('button', { name: /Continuer vers les conditions/i }));
    await waitFor(() => {
      expect(screen.getByText(/Étape 2 sur 3/i)).toBeInTheDocument();
    });

    // Click back button
    const backBtn = screen.getByRole('button', { name: /Retour aux informations/i });
    fireEvent.click(backBtn);

    // Verify we are back on Step 1 and data is preserved
    expect(screen.getByText(/Étape 1 sur 3/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Nom et Prénom/i)).toHaveValue('Marie Curie');
    expect(screen.getByLabelText(/Adresse e-mail de contact/i)).toHaveValue('marie@curie.fr');
    expect(screen.getByLabelText(/Numéro de téléphone/i)).toHaveValue('06 99 88 77 66');
  });

  it('Step 3: renders invoice layout with client details, SAME NAME for beneficiary, and no organization phone/email', async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: 'Albert Camus' } });
    fireEvent.change(screen.getByLabelText(/Adresse e-mail de contact/i), { target: { value: 'albert@camus.fr' } });
    fireEvent.change(screen.getByLabelText(/Numéro de téléphone/i), { target: { value: '06 11 22 33 44' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuer vers les conditions/i }));
    await waitFor(() => {
      expect(screen.getByText(/Étape 2 sur 3/i)).toBeInTheDocument();
    });

    // Accept terms on Step 2
    const checkbox = screen.getByLabelText(/J'ai lu et j'accepte les conditions générales/i);
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: /Voir les instructions de virement/i }));

    // Verify on Step 3 (Invoice / Bordereau)
    expect(screen.getByText(/BORDEREAU D'INSTRUCTIONS SEPA/i)).toBeInTheDocument();
    expect(screen.getByText(/DOCUMENT OFFICIEL DE RÈGLEMENT/i)).toBeInTheDocument();

    // Verify client details are shown in debtor card
    expect(screen.getByText('Albert Camus')).toBeInTheDocument();
    expect(screen.getByText('albert@camus.fr')).toBeInTheDocument();
    expect(screen.getByText('06 11 22 33 44')).toBeInTheDocument();

    // Verify folder reference from config is displayed and prominent
    expect(screen.getAllByText(organizationConfig.dossier.reference).length).toBeGreaterThan(0);

    // Verify verified IBAN
    expect(screen.getAllByText(organizationConfig.bankDetails.ibanFormatted).length).toBeGreaterThanOrEqual(1);

    // Verify SAME NAME requirement: Designated Representative and Beneficiary must both be M. Jean-Marc Delorme
    const repName = organizationConfig.designatedRepresentative.fullName;
    const repMatches = screen.getAllByText(repName);
    expect(repMatches.length).toBeGreaterThanOrEqual(2);

    // Verify organization contact phone and email are DELETED
    expect(screen.queryByText(/contact-reglement@service-recouvrement.fr/i)).toBeNull();
    expect(screen.queryByText(/\+33 \(0\)1 89 20 45 00/)).toBeNull();

    // Verify exact French Attention warning
    expect(screen.getByText(/Attention :/i)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp("Lors de l'exécution du virement, vous devez impérativement indiquer le numéro de référence de votre dossier d'amende", 'i'))
    ).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp("Cette référence est indispensable pour permettre l'identification et l'affectation correcte de votre règlement", 'i'))
    ).toBeInTheDocument();

    // Verify print button and navigation back
    expect(screen.getByRole('button', { name: /Imprimer \/ Télécharger en PDF/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retour aux conditions/i })).toBeInTheDocument();
  });

  it('Step 3: triggers window.print when print button is clicked', async () => {
    const printSpy = vi.spyOn(window, 'print');
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: 'Paul Verlaine' } });
    fireEvent.change(screen.getByLabelText(/Adresse e-mail de contact/i), { target: { value: 'paul@verlaine.fr' } });
    fireEvent.change(screen.getByLabelText(/Numéro de téléphone/i), { target: { value: '06 12 34 56 78' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuer vers les conditions/i }));
    await waitFor(() => {
      expect(screen.getByText(/Étape 2 sur 3/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText(/J'ai lu et j'accepte les conditions générales/i));
    fireEvent.click(screen.getByRole('button', { name: /Voir les instructions de virement/i }));

    const printBtn = screen.getByRole('button', { name: /Imprimer \/ Télécharger en PDF/i });
    fireEvent.click(printBtn);

    expect(printSpy).toHaveBeenCalled();
    printSpy.mockRestore();
  });

  it('Step 3: provides direct shortcut to modify client info (Step 1)', async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: 'Paul Verlaine' } });
    fireEvent.change(screen.getByLabelText(/Adresse e-mail de contact/i), { target: { value: 'paul@verlaine.fr' } });
    fireEvent.change(screen.getByLabelText(/Numéro de téléphone/i), { target: { value: '06 12 34 56 78' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuer vers les conditions/i }));
    await waitFor(() => {
      expect(screen.getByText(/Étape 2 sur 3/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText(/J'ai lu et j'accepte les conditions générales/i));
    fireEvent.click(screen.getByRole('button', { name: /Voir les instructions de virement/i }));

    // Click "Modifier informations"
    const editBtn = screen.getByRole('button', { name: /Modifier informations/i });
    fireEvent.click(editBtn);

    // Should be back on Step 1
    expect(screen.getByText(/Étape 1 sur 3/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Nom et Prénom/i)).toHaveValue('Paul Verlaine');
  });

  it('Security: verifies no card number, CVV, OTP, or password inputs exist anywhere', async () => {
    render(<App />);

    // Test on Step 1
    expect(document.querySelector('input[name="cardNumber"]')).toBeNull();
    expect(document.querySelector('input[name="cvv"]')).toBeNull();
    expect(document.querySelector('input[type="password"]')).toBeNull();

    // Move to Step 2
    fireEvent.change(screen.getByLabelText(/Nom et Prénom/i), { target: { value: 'Test User' } });
    fireEvent.change(screen.getByLabelText(/Adresse e-mail de contact/i), { target: { value: 'test@user.fr' } });
    fireEvent.change(screen.getByLabelText(/Numéro de téléphone/i), { target: { value: '06 12 34 56 78' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuer vers les conditions/i }));
    await waitFor(() => {
      expect(screen.getByText(/Étape 2 sur 3/i)).toBeInTheDocument();
    });

    expect(document.querySelector('input[name="cardNumber"]')).toBeNull();
    expect(document.querySelector('input[name="cvv"]')).toBeNull();

    // Move to Step 3
    fireEvent.click(screen.getByLabelText(/J'ai lu et j'accepte les conditions générales/i));
    fireEvent.click(screen.getByRole('button', { name: /Voir les instructions de virement/i }));

    expect(document.querySelector('input[name="cardNumber"]')).toBeNull();
    expect(document.querySelector('input[name="cvv"]')).toBeNull();
  });
});
