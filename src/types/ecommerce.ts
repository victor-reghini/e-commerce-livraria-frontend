export type ShippingCarrier = 'CORREIOS' | 'MELHOR_ENVIO' | 'RETIRADA';

export type ShippingService =
  | 'SEDEX'
  | 'PAC'
  | 'IMPRESSO_MODICO'
  | 'MELHOR_ENVIO_EXPRESSO'
  | 'MELHOR_ENVIO_ECONOMICO'
  | 'RETIRADA_BALCAO';

export type EcommercePaymentMethod =
  | 'PIX'
  | 'CREDIT_CARD'
  | 'BOLETO'
  | 'FATURAMENTO_A_PRAZO';

export type OrderStatus =
  | 'AGUARDANDO_PAGAMENTO'
  | 'PAGO'
  | 'FATURADO_A_PRAZO'
  | 'EM_SEPARACAO'
  | 'ENVIADO'
  | 'ENTREGUE'
  | 'CANCELADO';

export type PaymentStatus = 'PENDENTE' | 'PAGO' | 'RECUSADO' | 'CANCELADO' | 'ESTORNADO';

export type OrderType = 'LOJA_ONLINE' | 'VENDA_A_PRAZO' | 'CONSIGNADA' | 'DOACAO';

export type DonationStatus = 'SOLICITADA' | 'APROVADA' | 'RECUSADA';

export interface DonationRequest {
  id: string;
  customerName: string;
  customerEmail: string;
  customerDocument: string;
  customerPhone?: string | null;
  skuId: string;
  skuCode: string;
  productTitle: string;
  quantity: number;
  digital: boolean;
  message?: string | null;
  shippingCarrier?: ShippingCarrier | null;
  shippingService?: ShippingService | null;
  shippingAmount: number;
  shippingAddressFormatted?: string | null;
  status: DonationStatus;
  rejectionReason?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  orderId?: string | null;
  createdAt: string;
  /** Só na resposta da aprovação ou da recusa */
  email?: EmailResult | null;
}

export type BudgetStatus =
  | 'RASCUNHO'
  | 'AGUARDANDO_APROVACAO'
  | 'APROVADO'
  | 'FATURADO'
  | 'REJEITADO'
  | 'CANCELADO';

export interface ServerCartItem {
  id: string;
  skuId: string;
  skuCode: string;
  productTitle: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface CartResponse {
  id: string;
  sessionId?: string | null;
  customerId?: string | null;
  items: ServerCartItem[];
  subtotal: number;
  totalItems: number;
  updatedAt: string;
}

export interface ShippingQuote {
  carrier: ShippingCarrier;
  service: ShippingService;
  name: string;
  price: number;
  deliveryDays: number;
  available: boolean;
  error?: string | null;
}

export interface ShippingAddress {
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  zipCode: string;
}

export interface CheckoutRequest {
  sessionId?: string;
  customerName: string;
  customerEmail: string;
  customerDocument: string;
  customerPhone?: string;
  shippingAddress: ShippingAddress;
  shippingCarrier: ShippingCarrier;
  shippingService: ShippingService;
  paymentMethod: EcommercePaymentMethod;
  installments?: number;
  cardToken?: string;
  notes?: string;
  /** Total mostrado ao cliente; a API recusa a compra se o valor atual for outro. */
  expectedTotal?: number;
}

export interface OrderItem {
  id: string;
  skuId: string;
  skuCode: string;
  productTitle: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
  ncm?: string | null;
  cfop?: string | null;
}

export interface OrderPayment {
  id: string;
  paymentMethod: EcommercePaymentMethod;
  status: PaymentStatus;
  amount: number;
  installments: number;
  pixQrCode?: string | null;
  pixCopiaCola?: string | null;
  boletoBarcode?: string | null;
  boletoUrl?: string | null;
  boletoDueDate?: string | null;
  cardBrand?: string | null;
  cardLastFour?: string | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerDocument: string;
  customerPhone?: string | null;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  shippingAmount: number;
  totalAmount: number;
  shippingCarrier?: ShippingCarrier | null;
  shippingService?: ShippingService | null;
  trackingCode?: string | null;
  trackingUrl?: string | null;
  shippingAddressFormatted?: string | null;
  items: OrderItem[];
  payments: OrderPayment[];
  createdAt: string;
  paidAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  canceledAt?: string | null;
  orderType?: OrderType;
  /** Só na resposta do despacho de venda a prazo */
  boletoEmail?: EmailResult | null;
}

export interface BudgetItem {
  id: string;
  skuId: string;
  skuCode: string;
  productTitle: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
}

export interface CorporateBudget {
  id: string;
  budgetNumber: string;
  customerId?: string | null;
  corporateName: string;
  tradeName?: string | null;
  cnpj: string;
  stateRegistration?: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone?: string | null;
  status: BudgetStatus;
  subtotal: number;
  discount: number;
  shippingAmount: number;
  totalAmount: number;
  paymentTermsDays: number;
  dueDate?: string | null;
  notes?: string | null;
  rejectionReason?: string | null;
  invoicedOrderId?: string | null;
  items: BudgetItem[];
  createdAt: string;
  approvedAt?: string | null;
  companyId?: string | null;
  shippingAddressFormatted?: string | null;
  mirrorSentAt?: string | null;
  lockReleaseReason?: string | null;
  lockReleasedAt?: string | null;
  saleType?: OrderType;
  approvalLinkExpiresAt?: string | null;
  buyerDecisionName?: string | null;
  buyerDecisionAt?: string | null;
}

/** Situação do CPF/CNPJ na trava de inadimplência */
export interface CreditStatus {
  blocked: boolean;
  openAmount: number;
  openInvoices: Array<{
    orderId: string;
    orderNumber: string;
    amount: number;
    dueDate?: string | null;
    overdue: boolean;
  }>;
}

export interface EmailResult {
  sent: boolean;
  to: string;
  message: string;
  subject: string;
  body: string;
  /** Link de aprovação do comprador */
  link?: string | null;
}

export interface CreateBudgetRequest {
  customerId?: string;
  corporateName: string;
  tradeName?: string;
  cnpj: string;
  stateRegistration?: string;
  contactName: string;
  contactEmail: string;
  contactPhone?: string;
  paymentTermsDays: number;
  discount?: number;
  shippingAmount?: number;
  items: Array<{
    skuId: string;
    quantity: number;
    customUnitPrice?: number;
    discount?: number;
  }>;
  notes?: string;
  companyId?: string;
  shippingAddress: ShippingAddress;
  saleType?: OrderType;
}
