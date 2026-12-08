provider "helm" {
  kubernetes = {
    config_path = "/Users/leyveradairvasquezvelasco/.kube/config"
    # Fijado a minikube para que nunca apunte a otro cluster si cambia el contexto activo.
    config_context = "minikube"
  }
}
