#!/usr/bin/env bash
set -euo pipefail

node=career-assistant-control-plane
kube() {
  kubectl --context kind-career-assistant "$@"
}

# The single kind node's kubelet certificate covers its hostname only.
ip=$(kube get node "$node" -o jsonpath='{.status.addresses[?(@.type=="InternalIP")].address}')
docker exec "$node" cat /var/lib/kubelet/pki/kubelet.crt |
  kube -n kube-system create configmap kind-kubelet --from-file=kubelet.crt=/dev/stdin --dry-run=client -o yaml |
  kube apply -f -

kube apply -f https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.9.2/components.yaml
kube -n kube-system patch deployment metrics-server --patch "
spec:
  template:
    spec:
      hostAliases:
        - ip: '$ip'
          hostnames: ['$node']
      volumes:
        - name: kubelet-cert
          configMap:
            name: kind-kubelet
      containers:
        - name: metrics-server
          args:
            - --cert-dir=/tmp
            - --secure-port=10250
            - --kubelet-preferred-address-types=Hostname
            - --kubelet-certificate-authority=/etc/kind/kubelet.crt
            - --kubelet-use-node-status-port
            - --metric-resolution=15s
          volumeMounts:
            - name: kubelet-cert
              mountPath: /etc/kind
              readOnly: true"
kube -n kube-system rollout status deployment/metrics-server --timeout=120s
kube wait --for=condition=Available apiservice/v1beta1.metrics.k8s.io --timeout=60s
