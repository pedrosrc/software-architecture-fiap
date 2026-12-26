import { PAYMENT_STATUS } from "../../domain/constants/payment.constants.js";

export class PaymentValidator {
  constructor(data, paymentRepository, proposalRepository){
    this.data = data || {};
    this.proposalRepository = proposalRepository;
    this.paymentRepository = paymentRepository;
    this.errors = [];
  }

  async validateBase(){
    const { amount, status } = this.data;
    if (!amount || typeof amount !== 'number' || amount <= 0) {
      this.errors.push('amount é obrigatório e deve ser um número positivo.');
    }
    if (!status || (!Object.values(PAYMENT_STATUS).includes(status) && !Object.values(PAYMENT_STATUS).includes(status.toUpperCase()))) {
      this.errors.push('status é obrigatório e deve ser um valor válido.');
    }
    return this.errors;
  }

  async validateCreate(){
    await this.validateBase()
    if(this.errors.length > 0) return this.errors;
    const { proposalId } = this.data;

    if(proposalId){
      const proposal = await this.proposalRepository.findById(proposalId);
      if(!proposal) this.errors.push('Não existe nenhuma proposta com este proposalId.')
    }else{
      this.errors.push('É obrigatório informar o proposalId');
    }

    return this.errors
  }
}