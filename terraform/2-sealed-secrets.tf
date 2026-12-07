resource "helm_release" "sealed_secrets" {
  name       = "sealed-secrets"
  repository = "https://bitnami.github.io/sealed-secrets"
  chart      = "sealed-secrets"
  namespace  = "kube-system"
  version    = "2.22.0"

  # Con este nombre, el CLI kubeseal encuentra el controlador sin flags extra.
  values = [yamlencode({
    fullnameOverride = "sealed-secrets-controller"
  })]
}
